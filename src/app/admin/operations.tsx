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
}: {
  metrics: Metrics;
  pending: number;
}) {
  const tiles = [
    ["Awaiting confirmation", metrics.pending],
    ["In progress", metrics.active],
    ["Completed", metrics.completed],
    ["Expired", metrics.expired],
  ] as const;
  return (
    <>
      <h2>Orders</h2>
      <dl className={styles.metrics}>
        {tiles.map(([label, count]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{count.toLocaleString("en-IN")}</dd>
          </div>
        ))}
      </dl>
      <nav className={styles.jumps} aria-label="Review queues">
        <a href="#disputes">Open disputes ({metrics.open_disputes})</a>
        <a href="#applications">Pending stalls ({pending})</a>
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
      {!open.length && <p>No disputes awaiting review.</p>}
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
