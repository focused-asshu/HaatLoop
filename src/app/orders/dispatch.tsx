import type { Order } from "@/lib/accounts/order-model";
import { mode } from "@/lib/accounts/session";
import { DispatchForm } from "./dispatch-form";
import { dispatchClient } from "./dispatch-server";
import { indiaTime } from "./dispatch-model";
import s from "./dispatch.module.css";

async function Choices({ id }: { id: string }) {
  const db = await dispatchClient();
  const result = await db?.rpc("available_riders", { oid: id });
  if (!result || result.error)
    return (
      <p>Rider availability could not be checked. Refresh to try again.</p>
    );
  const riders = result.data as { id: string; name: string }[];
  if (!riders.length)
    return (
      <p>
        No riders available in this city. You can still deliver this order
        yourself.
      </p>
    );
  return (
    <DispatchForm id={id}>
      <label>
        Available in your city
        <select name="rid" required defaultValue="">
          <option value="" disabled>
            Choose a rider
          </option>
          {riders.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name} · {r.id.slice(0, 6)}
            </option>
          ))}
        </select>
      </label>
      <button className="button" name="decision" value="offer">
        Offer delivery
      </button>
    </DispatchForm>
  );
}

export async function Dispatch({
  order,
  vendor,
}: {
  order: Order;
  vendor: boolean;
}) {
  if (
    mode() !== "supabase" ||
    order.method !== "delivery" ||
    !["accepted", "dispatched"].includes(order.status)
  )
    return null;
  if (!order.rider_id) {
    if (!vendor || order.status !== "accepted") return null;
    return (
      <details className={s.panel}>
        <summary>Assign a delivery partner</summary>
        <p>
          The rider will see the delivery address and phone number once they
          accept.
        </p>
        <Choices id={order.id} />
      </details>
    );
  }
  const pending = order.rider_status === "offered";
  if (pending && !vendor) return null;
  return (
    <div className={s.panel}>
      <strong>
        {pending ? "Awaiting rider response" : "Delivery partner"} ·{" "}
        {order.rider_name || "Rider"}
      </strong>
      {order.status === "dispatched" && order.eta_at ? (
        <p>
          Rider’s estimated arrival ·{" "}
          <time dateTime={order.eta_at}>{indiaTime(order.eta_at)}</time>
        </p>
      ) : (
        !pending && (
          <p>
            The rider will share an arrival estimate when they leave the stall.
          </p>
        )
      )}
      {vendor && order.status === "accepted" && (
        <details>
          <summary>{pending ? "Withdraw offer" : "Remove rider"}</summary>
          <p>Confirm the order is still at the stall before changing riders.</p>
          <DispatchForm id={order.id}>
            <button className="button" name="decision" value="remove">
              Confirm removal
            </button>
          </DispatchForm>
        </details>
      )}
    </div>
  );
}
