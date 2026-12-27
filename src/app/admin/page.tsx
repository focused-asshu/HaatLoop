import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteShell } from "@/components/layout/site-shell";
import { reviewState } from "@/lib/accounts/review";
import { reviewOperations } from "@/lib/accounts/operations";
import { DisputeQueue, Overview } from "./operations";
import { applicationStatus } from "@/app/account/account-shell";
import { ReviewButtons } from "./review-buttons";
import { RiderQueue } from "./rider-queue";
import styles from "./admin.module.css";

export const metadata = {
  title: "Admin dashboard",
  robots: { index: false, follow: false },
  alternates: { canonical: "/admin" },
};

const filters = ["pending", "approved", "rejected", "all"] as const;
const submitted = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Kolkata",
});

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{
    status?: string | string[];
    case?: string | string[];
    rider?: string | string[];
    result?: string | string[];
  }>;
}) {
  const state = await reviewState();
  if (!state) notFound();

  const { applications, local } = state;
  const { status, result, case: outcome, rider } = await searchParams;
  const operations = await reviewOperations();
  const selected = filters.find((key) => status === key) ?? "pending";
  const visible = applications.filter(
    (item) => selected === "all" || item.status === selected,
  );
  return (
    <SiteShell currentPath="/admin">
      <div className={`container ${styles.workspace}`}>
        <p className="eyebrow">
          Admin / Marketplace{local && " · Local testing only"}
        </p>
        <h1>Admin dashboard</h1>
        {operations ? (
          <Overview
            filter={selected}
            metrics={operations.metrics}
            pending={applications.filter((a) => a.status === "pending").length}
          />
        ) : (
          <p className={styles.notice} role="alert">
            Order counts and disputes are unavailable. Refresh to try again.
          </p>
        )}
        {outcome === "saved" && (
          <p className={styles.notice} role="status">
            Dispute decision saved.
          </p>
        )}
        {outcome === "failed" && (
          <p className={styles.notice} role="alert">
            We couldn’t close the dispute. Check the current case status and
            make sure the reviewer is independent of this order.
          </p>
        )}
        {operations && <DisputeQueue {...operations} />}
        {!local && <RiderQueue result={rider} />}
        <h2 className={styles.sectionTitle} id="applications">
          Vendor applications
        </h2>
        <p>
          Check stall details before deciding. Approval does not open a stall
          for orders.
        </p>
        {result === "saved" && (
          <p className={styles.notice} role="status">
            Decision saved.
          </p>
        )}
        {result === "failed" && (
          <p className={styles.notice} role="alert">
            We couldn’t save this decision. Check the current status before
            trying again.
          </p>
        )}
        <nav className={styles.filters} aria-label="Application status">
          {filters.map((key) => (
            <Link
              key={key}
              href={
                key === "pending"
                  ? "/admin#applications"
                  : `/admin?status=${key}#applications`
              }
              aria-current={key === selected ? "page" : undefined}
              prefetch={false}
            >
              {key === "all"
                ? "All"
                : key === "pending"
                  ? "Pending"
                  : applicationStatus[key]}
              <span>
                {key === "all"
                  ? applications.length
                  : applications.filter((item) => item.status === key).length}
              </span>
            </Link>
          ))}
        </nav>
        {!visible.length && (
          <div className={styles.empty}>
            <h3>
              {selected === "pending"
                ? "No applications awaiting review."
                : "No applications here yet."}
            </h3>
            {selected !== "all" && (
              <Link className="text-link" href="/admin?status=all">
                View all applications
              </Link>
            )}
          </div>
        )}
        {visible.map((item) => {
          // SQLite returns UTC timestamps without an offset.
          const date = new Date(
            item.submittedAt.replace(
              /^(\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d)$/,
              "$1T$2Z",
            ),
          );
          return (
            <article className={styles.entry} key={item.owner}>
              <div>
                <p className={styles.meta}>
                  <span data-status={item.status}>
                    {applicationStatus[item.status]}
                  </span>
                  <time dateTime={date.toISOString()}>
                    {submitted.format(date)} IST
                  </time>
                </p>
                <h3>{item.stallName}</h3>
                <p>
                  {item.market} · {item.city}, {item.state} {item.pincode}
                </p>
              </div>
              <div>
                <p className="eyebrow">Contact</p>
                <a className="text-link" href={`tel:+91${item.phone}`}>
                  +91 {item.phone}
                </a>
                <p>
                  {[
                    item.pickup && "Stall pickup",
                    item.delivery && "Home delivery",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              {item.status === "pending" && (
                <ReviewButtons
                  owner={item.owner}
                  stall={item.stallName}
                  market={item.market}
                  phone={item.phone}
                />
              )}
            </article>
          );
        })}
      </div>
    </SiteShell>
  );
}
