import Link from "next/link";
import { redirect } from "next/navigation";
import { accountState } from "@/lib/accounts/server";
import {
  AccountShell,
  applicationStatus,
  applicationGuidance,
} from "@/app/account/account-shell";
import styles from "@/app/account/account.module.css";
import { ApplicationForm } from "./application-form";
import vendor from "../profile/profile.module.css";

export const metadata = {
  title: "Vendor application",
  robots: { index: false, follow: false },
  alternates: { canonical: "/vendor/onboarding" },
};
export default async function VendorOnboardingPage() {
  const { user, mode, application } = await accountState();
  if (!user) redirect("/account");
  return (
    <AccountShell
      vendor
      local={mode === "local"}
      title={application ? "Your application" : "Tell us about your stall."}
      description={
        application
          ? applicationGuidance[application.status]
          : "Use your stall’s location and a contact number. All fields are required. Applying does not open your stall for orders."
      }
    >
      {application ? (
        <>
          <p className={styles.status}>
            {applicationStatus[application.status]}
          </p>
          <h2>{application.stallName}</h2>
          {application.status === "approved" && (
            <Link className="button" href="/vendor">
              Manage inventory
            </Link>
          )}
          <dl className={`${styles.summary} ${vendor.summary}`}>
            <div>
              <dt>Market</dt>
              <dd>{application.market}</dd>
            </div>
            <div>
              <dt>Location</dt>
              <dd>
                {application.city}, {application.state} {application.pincode}
              </dd>
            </div>
            <div>
              <dt>Mobile</dt>
              <dd>{application.phone}</dd>
            </div>
            <div>
              <dt>Options</dt>
              <dd>
                {[
                  application.pickup && "Stall pickup",
                  application.delivery && "Home delivery",
                ]
                  .filter(Boolean)
                  .join(", ")}
              </dd>
            </div>
          </dl>
        </>
      ) : (
        <ApplicationForm />
      )}
      <Link href="/account" className="text-link">
        Back to account
      </Link>
    </AccountShell>
  );
}
