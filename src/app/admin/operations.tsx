import { resolveDispute } from "@/lib/accounts/operations";
import type { Dispute, Metrics } from "@/lib/accounts/operations-model";
import styles from "./admin.module.css";

const stamp = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Kolkata",
});

function Timestamp({ value }: { value: string }) {
  const date = new Date(
    value.replace(/^(\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d)$/, "$1T$2Z"),
  );
  return <time dateTime={date.toISOString()}>{stamp.format(date)} IST</time>;
}

export function Overview({
  metrics,
  pending,
  filter,
}: {
  metrics: Metrics;
  pending: number;
  filter: string;
}) {
  const tiles = [
    [
      "Awaiting confirmation",
      metrics.pending,
      "M12 3a9 9 0 1 0 .01 0M12 7v5l4 2",
    ],
    ["In progress", metrics.active, "M3 12h5l3-8 3 16 3-8h4"],
    ["Completed", metrics.completed, "M12 3a9 9 0 1 0 .01 0M8 12l3 3 5-6"],
    ["Expired", metrics.expired, "M5 3h14M5 21h14M7 3v4l10 10v4M17 3v4L7 17v4"],
  ] as const;
  const shown = tiles.reduce((sum, [, n]) => sum + n, 0);
  return (
    <>
      <section className={styles.overview} aria-label="Order overview">
        <div className={styles.bar}>
          <h2>Orders</h2>
          <a href={"/admin?status=" + filter} className={styles.refresh}>
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M20 10a8 8 0 1 0 0 5M20 4v6h-6" />
            </svg>
            Refresh
          </a>
        </div>
        <dl className={styles.metrics}>
          {tiles.map(([label, count, path]) => (
            <div key={label}>
              <dt>
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d={path} />
                </svg>
                {label}
              </dt>
              <dd>
                {count.toLocaleString("en-IN")}
                <span aria-hidden="true" className={styles.track}>
                  <span
                    style={{
                      width: shown ? (100 * count) / shown + "%" : "0%",
                    }}
                  />
                </span>
              </dd>
            </div>
          ))}
        </dl>
        {shown > 0 && (
          <p className={styles.caption}>
            Bars show the share of orders across these four statuses.
          </p>
        )}
      </section>
      <nav className={styles.jumps} aria-label="Review queues">
        <a href="#disputes">
          <span>{metrics.open_disputes}</span> Open disputes
        </a>
        <a href="#applications">
          <span>{pending}</span> Pending stalls
        </a>
      </nav>
    </>
  );
}

function Case({ item, blocked }: { item: Dispute; blocked: boolean }) {
  return (
    <article className={styles.case}>
      <div>
        <p className={styles.meta}>
          <span data-status={item.status === "open" ? "pending" : item.status}>
            {item.status === "open"
              ? "Open"
              : item.status === "resolved"
                ? "Resolved"
                : "Dismissed"}
          </span>
          <Timestamp value={item.created_at} />
        </p>
        <h3>Order #{item.order_id.slice(0, 8)}</h3>
        <p className={styles.reason}>{item.reason}</p>
      </div>
      {item.status !== "open" ? (
        <div>
          <p className="eyebrow">Reviewer note</p>
          <p className={styles.reason}>{item.resolution}</p>
          {item.reviewed_at && (
            <p className={styles.meta}>
              <Timestamp value={item.reviewed_at} />
            </p>
          )}
        </div>
      ) : blocked ? (
        <p>
          Another reviewer must decide this dispute because you took part in the
          order.
        </p>
      ) : (
        <form className={styles.decision} action={resolveDispute}>
          <input type="hidden" name="dispute_id" value={item.id} />
          <label>
            Decision
            <select name="decision" required defaultValue="">
              <option value="" disabled>
                Choose an outcome
              </option>
              <option value="resolved">Resolve dispute</option>
              <option value="dismissed">Dismiss dispute</option>
            </select>
          </label>
          <label>
            Reviewer note
            <textarea
              name="note"
              required
              rows={3}
              minLength={10}
              maxLength={500}
              aria-describedby={"hint-" + item.id}
            />
          </label>
          <p id={"hint-" + item.id}>
            Use 10–500 characters. Both parties can read your note. Saving
            closes this case without changing the order or issuing a refund.
          </p>
          <button type="submit" className="button">
            Save decision
          </button>
        </form>
      )}
    </article>
  );
}

export function DisputeQueue({
  disputes,
  userId,
  blockedOrderIds,
}: {
  disputes: Dispute[];
  userId: string;
  blockedOrderIds: string[];
}) {
  const blocked = new Set(blockedOrderIds);
  const open = disputes.filter((item) => item.status === "open");
  const closed = disputes.filter((item) => item.status !== "open");
  return (
    <section aria-labelledby="disputes">
      <h2 id="disputes" className={styles.sectionTitle}>
        Order disputes
      </h2>
      {!open.length && (
        <p className={styles.clear}>
          <span aria-hidden="true">✓</span>No disputes awaiting review.
        </p>
      )}
      {open.map((item) => (
        <Case
          key={item.id}
          item={item}
          blocked={userId === item.opened_by || blocked.has(item.order_id)}
        />
      ))}
      <details className={styles.history}>
        <summary>Dispute history ({closed.length})</summary>
        {!closed.length && <p>No closed disputes yet.</p>}
        {closed.map((item) => (
          <Case key={item.id} item={item} blocked />
        ))}
      </details>
    </section>
  );
}
