import Link from "next/link";
import { pay } from "./pay";
import { paymentsEnabled } from "@/lib/payment";
import { Produce } from "@/components/brand/produce";
import { myCases, openDispute } from "@/lib/accounts/operations";
import { SiteShell } from "@/components/layout/site-shell";
import { orderList, changeOrder } from "@/lib/accounts/orders";
import type { Order } from "@/lib/accounts/order-model";
import { formatINR } from "@/lib/currency";
import { ClearCart } from "../cart/clear";
import s from "./board.module.css";
import { deliveryGuidance, dispatchStages, dispatchStage } from "./delivery";
import { DeliveryRefresh } from "./delivery-refresh";
import { Tracking } from "./tracking";
import { Dispatch } from "./dispatch";
import { mode } from "@/lib/accounts/session";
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
const symbols = {
  pending: "M12 7v5l3 2 M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0",
  accepted: "M5 4h14v17H5z M9 2v4m6-4v4M8 13l3 3 5-6",
  ready: "M2 10h20l-3 10H5z M6 10l4-7m8 7-4-7M9 14v2m6-2v2",
  dispatched:
    "M2 6h12v11H8m-4 0H2V6m12 3h4l4 5v3h-2m-4 0h-2 M8 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0m12 0a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
  completed: "M4 12l5 5L20 6",
};
function pickupGuidance(order: Order, vendor: boolean) {
  const reference = "#" + order.id.slice(0, 8);
  switch (order.status) {
    case "pending":
      return vendor
        ? "Accept only if you can have the produce ready at the requested time."
        : "The pickup time is a request. Wait for confirmation before making plans.";
    case "accepted":
      return vendor
        ? `Pack the produce for ${reference} and mark it ready when the buyer can collect it.`
        : "Your time is confirmed. Refresh this page and wait for the stall to mark your order ready before heading out.";
    case "ready":
      return vendor
        ? `Match the buyer’s order number to ${reference}. Check the items and payment status together.`
        : `Show order ${reference} at ${order.stall_name}. Check your items and payment status before leaving.`;
    default:
      return null;
  }
}
function controls(order: Order, vendor: boolean) {
  const choices: (keyof typeof actions)[] = [];
  if (order.status === "pending") {
    if (vendor) choices.push("accepted", "rejected");
    else choices.push("cancelled");
  } else if (order.status === "accepted") {
    if (vendor && !order.rider_id)
      choices.push(order.method === "pickup" ? "ready" : "dispatched");
    choices.push("cancelled");
  } else if (
    vendor &&
    !order.rider_id &&
    ["ready", "dispatched"].includes(order.status)
  )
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
  const [orders, cases] = await Promise.all([orderList(vendor), myCases()]);
  const placed = !vendor && orders.find((o) => o.id === query.placed);
  const path = vendor ? "/vendor/orders" : "/orders";
  const open = orders.filter(
    (o) =>
      !["completed", "cancelled", "rejected", "expired"].includes(o.status),
  );
  const history = query.view === "history";
  const method =
    vendor && (query.method === "delivery" || query.method === "pickup")
      ? query.method
      : "all";
  const stage = method === "delivery" ? dispatchStage(query.stage) : undefined;
  const deliveries = open.filter((o) => o.method === "delivery");
  const now = new Date().getTime();
  const list = history
    ? orders.filter((o) => !open.includes(o))
    : vendor
      ? open
          .filter((o) => method === "all" || o.method === method)
          .filter((o) => !stage || o.status === stage)
          .sort((a, b) => Date.parse(a.slot) - Date.parse(b.slot))
      : open;
  return (
    <SiteShell currentPath={path}>
      <div className={s.board}>
        {query.payment === "check" && (
          <p role="alert">
            Payment could not be verified. Check the order again before paying
            or collecting money. Report an issue if this persists.
          </p>
        )}
        <header className={s.intro}>
          <p className="eyebrow">
            {vendor ? "Vendor dashboard" : "Your account"}
          </p>
          <h1>{vendor ? "Stall orders" : "My orders"}</h1>
          <p>
            {vendor
              ? "Check the requested time before accepting. Verify payment at handoff."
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
              href={
                history
                  ? path + "?view=history"
                  : method === "all"
                    ? path
                    : path +
                      "?method=" +
                      method +
                      (stage ? "&stage=" + stage : "")
              }
              className="text-link"
            >
              Refresh status
            </a>
          </div>
          {!history && method !== "pickup" && deliveries.length > 0 && (
            <DeliveryRefresh />
          )}
        </header>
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
        {vendor && !history && open.length > 0 && (
          <div className={s.queue}>
            <p className="eyebrow">
              Preparation queue · Earliest handoff first
            </p>
            <div className={s.row}>
              {(["all", "pickup", "delivery"] as const).map((key) => (
                <Link
                  key={key}
                  href={key === "all" ? path : path + "?method=" + key}
                  aria-current={method === key ? "page" : undefined}
                >
                  {key === "all"
                    ? "All orders"
                    : key === "delivery"
                      ? "Delivery"
                      : "Pickup"}{" "}
                  (
                  {open.filter((o) => key === "all" || o.method === key).length}
                  )
                </Link>
              ))}
            </div>
            {method === "delivery" && deliveries.length > 0 && (
              <>
                <p className="eyebrow">Dispatch queue</p>
                <div className={s.row} role="group" aria-label="Delivery stage">
                  <Link
                    href={path + "?method=delivery"}
                    aria-current={!stage ? "page" : undefined}
                  >
                    All deliveries
                  </Link>
                  {dispatchStages.map(([key, label]) => (
                    <Link
                      key={key}
                      href={path + "?method=delivery&stage=" + key}
                      aria-current={stage === key ? "page" : undefined}
                    >
                      {label} (
                      {deliveries.filter((o) => o.status === key).length})
                    </Link>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
        {!list.length && (
          <div className={s.empty}>
            <Produce kind="tomato" />
            <Produce kind="greens" />
            <Produce kind="lemon" />
            <h2>
              {history
                ? "No past orders yet."
                : stage
                  ? "No deliveries at this stage."
                  : method === "all"
                    ? "No active orders."
                    : "No " + method + " orders."}
            </h2>
            <Link className="button" href={vendor ? "/vendor" : "/marketplace"}>
              {vendor ? "View stock" : "Find produce"}
            </Link>
          </div>
        )}
        {list.map((o) => {
          const pickup = o.method === "pickup";
          const issues = cases?.disputes.filter((d) => d.order_id === o.id);
          const steps: (keyof typeof symbols)[] = [
            "pending",
            "accepted",
            pickup ? "ready" : "dispatched",
            "completed",
          ];
          return (
            <article key={o.id} className={s.ticket}>
              <div className={s.top}>
                <p className="eyebrow">
                  #{o.id.slice(0, 8)} ·{" "}
                  {pickup ? "Stall pickup" : "Home delivery"}
                </p>
                <strong data-state={o.status}>{names[o.status]}</strong>
              </div>
              <h2>{o.stall_name}</h2>
              {o.status === "pending" && (
                <p className={s.hold}>
                  {vendor ? "Confirm by" : "Awaiting stall confirmation until"}{" "}
                  {time.format(Date.parse(o.created_at) + 1800000)} IST.
                </p>
              )}
              {o.status === "expired" && (
                <p>
                  The stall did not confirm within 30 minutes. Your stock hold
                  was released.
                </p>
              )}
              {!history && (
                <ol aria-label="Order progress">
                  {steps.map((step, i) => (
                    <li
                      key={step}
                      aria-current={step === o.status ? "step" : undefined}
                      data-done={
                        i <= steps.findIndex((status) => status === o.status)
                      }
                    >
                      <span aria-hidden="true">
                        <svg
                          width="20"
                          height="20"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d={symbols[step]} />
                        </svg>
                      </span>
                      {names[step]}
                    </li>
                  ))}
                </ol>
              )}
              <div className={s.columns}>
                <div>
                  <p className="eyebrow">
                    {pickup ? "Pickup" : "Delivery"} details
                  </p>
                  <time dateTime={o.slot}>
                    {time.format(new Date(o.slot))} IST
                  </time>
                  <p>{pickup ? o.market + ", " + o.city : o.address}</p>
                  {!history && !o.rider_id && (
                    <p className={s.hold}>
                      {pickup
                        ? pickupGuidance(o, vendor)
                        : deliveryGuidance(o, vendor, now)}
                    </p>
                  )}
                  {vendor && !history && (
                    <a className="text-link" href={"tel:+91" + o.phone}>
                      {o.phone}
                    </a>
                  )}
                </div>
                <div className={s.receipt}>
                  <p className="eyebrow">Order summary</p>
                  {o.items.map((line) => (
                    <div className={s.line} key={line.id}>
                      <span>
                        {line.name}
                        <small>
                          {line.quantity} {line.unit} ×{" "}
                          {formatINR(line.price_paise)}
                        </small>
                      </span>
                      <span>{formatINR(line.quantity * line.price_paise)}</span>
                    </div>
                  ))}
                  <div className={s.line}>
                    <strong>Order total</strong>
                    <strong>{formatINR(o.total_paise)}</strong>
                  </div>
                </div>
              </div>
              {mode() === "supabase" &&
                o.method === "delivery" &&
                ["accepted", "dispatched"].includes(o.status) && (
                  <Dispatch order={o} vendor={vendor} />
                )}
              {mode() === "supabase" &&
                (!vendor || !o.rider_id) &&
                o.method === "delivery" &&
                o.status === "dispatched" && (
                  <Tracking id={o.id} vendor={vendor} />
                )}
              {o.payment_state === "paid" ? (
                <strong>Paid online · No payment due</strong>
              ) : o.payment_state === "processing" ? (
                <p role="status">
                  Online payment pending. Do not pay or collect cash until
                  resolved.
                </p>
              ) : null}
              <div className={s.row}>
                {paymentsEnabled() &&
                  ["ready", "dispatched"].includes(o.status) &&
                  o.total_paise >= 100 &&
                  (o.payment_state === "processing" ||
                    (!vendor &&
                      o.payment_state === "offline" &&
                      !o.payment_link_id)) && (
                    <form action={pay}>
                      <input type="hidden" name="id" value={o.id} />
                      <input
                        type="hidden"
                        name="vendor"
                        value={vendor ? "yes" : "no"}
                      />
                      <button className="button">
                        {o.payment_state === "processing"
                          ? vendor
                            ? "Check payment"
                            : "Check or resume payment"
                          : "Pay online with Razorpay"}
                      </button>
                    </form>
                  )}
                {o.payment_state !== "processing" && controls(o, vendor)}
              </div>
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
