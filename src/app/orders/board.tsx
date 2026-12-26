import Link from "next/link";
import { myCases, openDispute } from "@/lib/accounts/operations";
import { SiteShell } from "@/components/layout/site-shell";
import { orderList, changeOrder } from "@/lib/accounts/orders";
import type { Order, OrderStatus } from "@/lib/accounts/order-model";
import { formatINR } from "@/lib/currency";
import { ClearCart } from "../cart/clear";
import s from "./board.module.css";
type Query = Record<string, string | string[] | undefined>;
export type Props = { searchParams: Promise<Query> };
const names = {
  expired: "Expired",
  pending: "Awaiting confirmation",
  accepted: "Confirmed",
  ready: "Ready for pickup",
  dispatched: "Out for delivery",
  completed: "Completed",
  cancelled: "Cancelled",
  rejected: "Declined",
};
const actions = {
  accepted: "Accept order",
  rejected: "Decline order",
  ready: "Mark ready for pickup",
  dispatched: "Mark out for delivery",
  completed: "Complete order",
  cancelled: "Cancel request",
};
const time = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Kolkata",
});
function controls(order: Order, vendor: boolean) {
  const choices: (keyof typeof actions)[] = [];
  if (order.status === "pending") {
    if (vendor) choices.push("accepted", "rejected");
    else choices.push("cancelled");
  } else if (order.status === "accepted") {
    if (vendor)
      choices.push(order.method === "pickup" ? "ready" : "dispatched");
    choices.push("cancelled");
  } else if (vendor && ["ready", "dispatched"].includes(order.status))
    choices.push("completed");
  return choices.map((next) => {
    const button = (
      <form action={changeOrder} key={next}>
        <input type="hidden" name="vendor" value={vendor ? "yes" : "no"} />
        <input type="hidden" name="id" value={order.id} />
        <input type="hidden" name="next" value={next} />
        <button className="button">{actions[next]}</button>
      </form>
    );
    return ["cancelled", "rejected", "completed"].includes(next) ? (
      <details key={next}>
        <summary>{actions[next]}</summary>
        <p>
          {next === "completed"
            ? "Confirm handoff and payment before completing."
            : "This releases the reserved stock and cannot be undone."}
        </p>
        {button}
      </details>
    ) : (
      button
    );
  });
}
export async function OrderBoard({
  vendor,
  query,
}: {
  vendor: boolean;
  query: Query;
}) {
  const orders = await orderList(vendor);
  const cases = await myCases();
  const placed = !vendor && orders.find((o) => o.id === query.placed);
  const path = vendor ? "/vendor/orders" : "/orders";
  const open = orders.filter(
    (o) =>
      !["completed", "cancelled", "rejected", "expired"].includes(o.status),
  );
  const history = query.view === "history";
  const list = history ? orders.filter((o) => !open.includes(o)) : open;
  return (
    <SiteShell currentPath={path}>
      <div className={s.board}>
        <p className="eyebrow">
          {vendor ? "Vendor dashboard" : "Your account"}
        </p>
        <h1>{vendor ? "Stall orders" : "My orders"}</h1>
        <p>
          {vendor
            ? "Check the requested time before accepting. Collect payment at handoff."
            : "Times are requests until the stall confirms. Pay at pickup or delivery."}
        </p>
        <div className={s.row}>
          <Link
            href={vendor ? "/vendor" : "/marketplace"}
            className="text-link"
          >
            {vendor ? "Manage inventory" : "Browse marketplace"}
          </Link>
          <Link className="text-link" href="/notifications">
            Notifications
          </Link>
          <a
            href={history ? path + "?view=history" : path}
            className="text-link"
          >
            Refresh status
          </a>
        </div>
        {query.case === "saved" && <p role="status">Issue sent for review.</p>}
        {query.case === "failed" && (
          <p role="alert">
            Couldn’t submit this issue. Check your order and try again.
          </p>
        )}
        {!cases && (
          <p role="alert">Issue history is unavailable. Try refreshing.</p>
        )}
        {placed && (
          <>
            <ClearCart requestId={placed.request_id} />
            <p role="status">
              Order #{placed.id.slice(0, 8)} received. Check its status below.
            </p>
          </>
        )}
        {query.failed && (
          <p role="alert">
            Couldn’t update the order. Refresh and check its current status.
          </p>
        )}
        {query.updated && (
          <p role="status">Order updated. Finished orders appear in History.</p>
        )}
        <nav aria-label="Order status" className={s.row}>
          <Link aria-current={!history ? "page" : undefined} href={path}>
            Active ({open.length})
          </Link>
          <Link
            aria-current={history ? "page" : undefined}
            href={path + "?view=history"}
          >
            History ({orders.length - open.length})
          </Link>
        </nav>
        {!list.length && (
          <p>{history ? "No past orders yet." : "No active orders."}</p>
        )}
        {list.map((o) => {
          const pickup = o.method === "pickup";
          const issues = cases?.disputes.filter((d) => d.order_id === o.id);
          const steps: OrderStatus[] = [
            "pending",
            "accepted",
            pickup ? "ready" : "dispatched",
            "completed",
          ];
          return (
            <article key={o.id}>
              <div className={s.row}>
                <p className="eyebrow">
                  #{o.id.slice(0, 8)} ·{" "}
                  {pickup ? "Stall pickup" : "Home delivery"}
                </p>
                <strong>{names[o.status]}</strong>
              </div>
              <h2>{o.stall_name}</h2>
              {o.status === "pending" && (
                <p className={s.hold}>
                  Confirm by {time.format(Date.parse(o.created_at) + 1800000)}{" "}
                  IST or the reservation expires.
                </p>
              )}
              {o.status === "expired" && (
                <p>
                  The stall did not confirm within 30 minutes. Your stock hold
                  was released.
                </p>
              )}
              <p>{time.format(new Date(o.slot))} IST</p>
              <p>{pickup ? o.market + ", " + o.city : o.address}</p>
              {vendor && !history && (
                <a className="text-link" href={"tel:+91" + o.phone}>
                  {o.phone}
                </a>
              )}
              {!history && (
                <ol>
                  {steps.map((step, i) => (
                    <li
                      key={step}
                      aria-current={step === o.status ? "step" : undefined}
                      data-done={i <= steps.indexOf(o.status)}
                    >
                      {names[step]}
                    </li>
                  ))}
                </ol>
              )}
              {o.items.map((line) => (
                <div className={s.row} key={line.id}>
                  <span>
                    {line.name} · {line.quantity} {line.unit} ×{" "}
                    {formatINR(line.price_paise)}
                  </span>
                  <span>{formatINR(line.quantity * line.price_paise)}</span>
                </div>
              ))}
              <div className={s.row}>
                <strong>Order total</strong>
                <strong>{formatINR(o.total_paise)}</strong>
              </div>
              <div className={s.row}>{controls(o, vendor)}</div>
              {issues?.map((d) => (
                <section className={s.issue} key={d.id}>
                  <strong>Issue · {d.status}</strong>
                  <p>{d.reason}</p>
                  {d.resolution && <p>Reviewer response — {d.resolution}</p>}
                </section>
              ))}
              {cases && !issues?.some((d) => d.opened_by === cases.userId) && (
                <details className={s.issue}>
                  <summary>Report an issue</summary>
                  <form action={openDispute}>
                    <input type="hidden" name="order_id" value={o.id} />
                    <input
                      type="hidden"
                      name="vendor"
                      value={vendor ? "yes" : "no"}
                    />
                    <input
                      type="hidden"
                      name="history"
                      value={history ? "yes" : "no"}
                    />
                    <label>
                      What happened?
                      <textarea
                        name="reason"
                        required
                        minLength={10}
                        maxLength={500}
                        rows={4}
                      />
                    </label>
                    <p>
                      Both parties and reviewers can see your report. Leave out
                      contact and payment details. Reporting does not cancel
                      your order.
                    </p>
                    <button className="button">Submit issue</button>
                  </form>
                </details>
              )}
            </article>
          );
        })}
      </div>
    </SiteShell>
  );
}
