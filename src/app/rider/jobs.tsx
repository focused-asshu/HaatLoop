import { formatINR } from "@/lib/currency";
import { dispatchClient } from "../orders/dispatch-server";
import { DispatchForm } from "../orders/dispatch-form";
import { indiaTime } from "../orders/dispatch-model";
import { Tracking } from "../orders/tracking";
import { DeliveryRefresh } from "../orders/delivery-refresh";
import s from "../orders/dispatch.module.css";

type Job = {
  id: string;
  stall_name: string;
  market: string;
  city: string;
  slot: string;
  address: string | null;
  phone: string | null;
  rider_status: "offered" | "accepted";
  eta_at: string | null;
  status: "accepted" | "dispatched";
  total_paise: number;
  payment_state: "offline" | "paid" | "processing";
};

function JobCard({ job }: { job: Job }) {
  const offered = job.rider_status === "offered";
  const driving = job.status === "dispatched";
  return (
    <article className={s.job}>
      <p className="eyebrow">
        {offered ? "New offer" : driving ? "On the way" : "Collect at stall"} ·
        #{job.id.slice(0, 8)}
      </p>
      <h3>{job.stall_name}</h3>
      <p>
        {job.market}, {job.city}
      </p>
      <p>
        Requested arrival ·{" "}
        <time dateTime={job.slot}>{indiaTime(job.slot)}</time>
      </p>
      {offered ? (
        <>
          <p>Accept to see the buyer’s address and phone number.</p>
          <DispatchForm id={job.id}>
            <button className="button" name="decision" value="accept">
              Accept delivery
            </button>
            <button className={s.link} name="decision" value="decline">
              Decline offer
            </button>
          </DispatchForm>
        </>
      ) : (
        <>
          <div className={s.panel}>
            <strong>Deliver to</strong>
            <p>{job.address}</p>
            {job.phone && (
              <a className="text-link" href={"tel:+91" + job.phone}>
                Call buyer · {job.phone}
              </a>
            )}
            <p>
              {job.payment_state === "paid"
                ? "Paid online. Do not collect cash."
                : job.payment_state === "processing"
                  ? "Payment pending. Wait for confirmation before handoff."
                  : "Collect " + formatINR(job.total_paise) + " at handoff."}
            </p>
          </div>
          {driving && job.eta_at && (
            <p>
              Estimated arrival ·{" "}
              <time dateTime={job.eta_at}>{indiaTime(job.eta_at)}</time>
            </p>
          )}
          <details>
            <summary>
              {driving
                ? "Update arrival estimate"
                : "Confirm collection and start delivery"}
            </summary>
            <DispatchForm id={job.id}>
              <label>
                Minutes until arrival
                <input
                  type="number"
                  name="minutes"
                  min="1"
                  max="180"
                  required
                  inputMode="numeric"
                  placeholder="1–180"
                />
              </label>
              <button
                className="button"
                name="decision"
                value={driving ? "eta" : "dispatch"}
              >
                {driving ? "Update ETA" : "Start delivery"}
              </button>
            </DispatchForm>
          </details>
          {driving && (
            <>
              <Tracking id={job.id} vendor />
              {job.payment_state !== "processing" && (
                <details>
                  <summary>Complete delivery</summary>
                  <p>
                    Confirm the buyer has received the order and payment is
                    settled.
                  </p>
                  <DispatchForm id={job.id}>
                    <button className="button" name="decision" value="complete">
                      Confirm handoff
                    </button>
                  </DispatchForm>
                </details>
              )}
            </>
          )}
        </>
      )}
    </article>
  );
}
export async function RiderJobs() {
  const db = await dispatchClient();
  const result = await db?.rpc("rider_jobs");
  if (!result || result.error)
    return (
      <p role="alert">Deliveries could not be loaded. Refresh to try again.</p>
    );
  const jobs = result.data as Job[];
  return (
    <section className={s.jobs}>
      <h2>Your deliveries</h2>
      {jobs.length ? (
        jobs.map((job) => <JobCard key={job.id} job={job} />)
      ) : (
        <p>No pending offers or active deliveries.</p>
      )}
      <DeliveryRefresh />
    </section>
  );
}
