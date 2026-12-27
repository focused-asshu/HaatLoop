import { reviews, decideRider } from "../rider/actions";
import styles from "./admin.module.css";

export async function RiderQueue({ result }: { result?: string | string[] }) {
  const riders = await reviews();
  const pending = riders?.filter((r) => r.status === "pending");
  return (
    <section id="riders">
      <h2 className={styles.sectionTitle}>Delivery partner applications</h2>
      {result === "saved" && (
        <p role="status" className={styles.notice}>
          Rider decision saved.
        </p>
      )}
      {result === "failed" && (
        <p role="alert" className={styles.notice}>
          Decision unavailable. Check the current application before retrying.
        </p>
      )}
      {!pending ? (
        <p role="alert">Couldn’t load the rider queue. Refresh to try again.</p>
      ) : pending.length === 0 ? (
        <p>No riders awaiting review.</p>
      ) : (
        <p>Verify each rider’s identity and delivery area before approving.</p>
      )}
      {pending?.map((r) => (
        <article className={styles.entry} key={r.id}>
          <div>
            <h3>{r.name}</h3>
            <p>{r.city}</p>
          </div>
          <a className="text-link" href={"tel:+91" + r.phone}>
            +91 {r.phone}
          </a>
          <details className={styles.history}>
            <summary>Review {r.name}</summary>
            <form action={decideRider} className={styles.controls}>
              <input type="hidden" name="rid" value={r.id} />
              <button className="button" name="decision" value="approve">
                Approve
              </button>
              <button className="text-link" name="decision" value="decline">
                Decline
              </button>
            </form>
          </details>
        </article>
      ))}
    </section>
  );
}
