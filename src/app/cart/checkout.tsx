"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { placeOrder } from "@/lib/accounts/orders";
import type { LiveListing } from "@/lib/accounts/listings";
import { formatINR } from "@/lib/currency";
import { save, useBasket } from "./basket";
import styles from "./cart.module.css";

type Listing = Omit<
  LiveListing,
  "photo" | "state" | "category" | "description"
>;
const ist = (date: number) =>
  new Date(date + 330 * 60000).toISOString().slice(0, 16);

export function Checkout({
  items,
  signedIn,
}: {
  items: Listing[] | null;
  signedIn: boolean;
}) {
  const cart = useBasket();
  const [result, action, pending] = useActionState(placeOrder, { error: "" });
  const [blocked, setBlocked] = useState(false);
  const [delivery, setDelivery] = useState<boolean | null>(null);
  const [time, setTime] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [now] = useState(() => Date.now());
  const shop = (
    <Link className="text-link" href="/marketplace">
      Browse marketplace
    </Link>
  );
  if (!cart) return <p role="status">Checking your cart…</p>;
  if (!cart.lines.length)
    return (
      <div className={styles.panel}>
        <h2>Your cart is empty.</h2>
        {shop}
      </div>
    );
  if (!items)
    return (
      <p role="alert">
        We couldn’t check stock. Your cart is saved on this device.{" "}
        <a href="/cart" className="text-link">
          Try again
        </a>
      </p>
    );
  const rows = cart.lines.map((line) => {
    const current = items.find(
      (i) => i.id === line.id && i.stall_id === line.stall_id,
    );
    const changed =
      current &&
      (current.unit !== line.unit ||
        current.name !== line.name ||
        current.price_paise !== line.price_paise);
    return { line, current, changed };
  });
  const stall = rows.find((r) => r.current)?.current;
  const ready = rows.every(
    ({ line, current, changed }) =>
      current && !changed && current.quantity >= line.quantity,
  );
  const total = cart.lines.reduce(
    (sum, line) => sum + line.quantity * line.price_paise,
    0,
  );
  const deliver = stall && (!stall.pickup || (delivery && stall.delivery));
  const slot = time ? Date.parse(time + ":00+05:30") : NaN;
  function update(id: string, quantity: number, item?: Listing) {
    if (!cart) return;
    const next = cart.lines
      .map((line) =>
        line.id !== id
          ? line
          : {
              ...line,
              quantity,
              ...(item
                ? {
                    name: item.name,
                    price_paise: item.price_paise,
                    unit: item.unit,
                  }
                : {}),
            },
      )
      .filter((line) => line.quantity > 0);
    setBlocked(!save(next));
  }
  return (
    <div className={styles.layout}>
      <section className={styles.panel}>
        <h2>{stall?.stall_name ?? "Review your items"}</h2>
        {stall && (
          <p>
            {stall.market}, {stall.city}
            {stall.hours && (
              <>
                <br />
                Hours · {stall.hours}
              </>
            )}
          </p>
        )}
        {rows.map(({ line, current, changed }) => (
          <article key={line.id} className={styles.line}>
            <h3>{line.name}</h3>
            <div className={styles.row}>
              <span>
                {formatINR(line.price_paise)} / {line.unit}
              </span>
              <strong>{formatINR(line.price_paise * line.quantity)}</strong>
            </div>
            <div className={styles.row}>
              <div className={styles.stepper}>
                <button
                  disabled={pending || line.quantity === 1}
                  aria-label={"Decrease " + line.name}
                  onClick={() => update(line.id, line.quantity - 1)}
                >
                  −
                </button>
                <span aria-live="polite">
                  {line.quantity} {line.unit}
                </span>
                <button
                  disabled={
                    pending || !current || line.quantity >= current.quantity
                  }
                  aria-label={"Increase " + line.name}
                  onClick={() => update(line.id, line.quantity + 1)}
                >
                  +
                </button>
              </div>
              <button
                disabled={pending}
                className="text-link"
                onClick={() => update(line.id, 0)}
              >
                Remove
              </button>
            </div>
            {!current ? (
              <p role="alert">Unavailable. Remove this item to continue.</p>
            ) : changed || line.quantity > current.quantity ? (
              <div role="alert">
                <p>
                  Listing updated. {current.name} · {current.quantity}{" "}
                  {current.unit} available at {formatINR(current.price_paise)} /{" "}
                  {current.unit}.
                </p>
                <button
                  className="text-link"
                  disabled={pending}
                  onClick={() =>
                    update(
                      line.id,
                      Math.min(line.quantity, current.quantity),
                      current,
                    )
                  }
                >
                  Accept updated details
                </button>
              </div>
            ) : null}
          </article>
        ))}
        {blocked && (
          <p role="alert">Allow browser storage to edit your cart.</p>
        )}
        <div className={styles.row}>
          <strong>Subtotal</strong>
          <strong>{formatINR(total)}</strong>
        </div>
        {shop}
      </section>
      <section className={styles.panel}>
        <h2>Checkout</h2>
        {!ready || !stall ? (
          <p>Resolve the changes in your cart before placing an order.</p>
        ) : !signedIn ? (
          <>
            <p>Sign in to request a time. Your cart stays on this device.</p>
            <Link href="/account" className="button">
              Sign in
            </Link>
          </>
        ) : (
          <form action={action} className={styles.form}>
            <input
              type="hidden"
              name="items"
              value={JSON.stringify(
                cart.lines.map(({ id, quantity, price_paise }) => ({
                  id,
                  quantity,
                  price_paise,
                })),
              )}
            />
            <input type="hidden" name="request_id" value={cart.requestId} />
            <input
              type="hidden"
              name="slot"
              value={Number.isFinite(slot) ? new Date(slot).toISOString() : ""}
            />
            <label>
              How to get it
              <select
                name="method"
                value={deliver ? "delivery" : "pickup"}
                onChange={(e) => setDelivery(e.target.value === "delivery")}
              >
                {stall.pickup && (
                  <option value="pickup">Reserve and pick up</option>
                )}
                {stall.delivery && (
                  <option value="delivery">Home delivery</option>
                )}
              </select>
            </label>
            <label>
              Requested {deliver ? "delivery" : "pickup"} time (IST)
              <input
                name="time"
                type="datetime-local"
                required
                min={ist(now + 3660000)}
                max={ist(now + 604800000)}
                value={time}
                onChange={(e) => setTime(e.target.value)}
              />
            </label>
            <p>
              Choose a time between one hour and seven days from now. The stall
              has 30 minutes to confirm before the reservation expires.
            </p>
            <label>
              Mobile number
              <input
                type="tel"
                autoComplete="tel-national"
                name="phone"
                required
                pattern="[6-9][0-9]{9}"
                maxLength={10}
                placeholder="10-digit Indian mobile number"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </label>
            {deliver && (
              <label>
                Delivery address
                <textarea
                  name="address"
                  autoComplete="street-address"
                  required
                  minLength={10}
                  maxLength={300}
                  rows={3}
                  placeholder="House, street, locality, city and PIN code"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                />
              </label>
            )}
            <p>
              The stall will receive your number{deliver ? " and address" : ""}{" "}
              to fulfil this order. Pay {formatINR(total)}{" "}
              {deliver ? "on delivery" : "at pickup"}.
            </p>
            {result.error && (
              <p role="alert">
                {result.error}{" "}
                <a className="text-link" href="/cart">
                  Refresh cart
                </a>
              </p>
            )}
            <button type="submit" className="button" disabled={pending}>
              {pending ? "Placing order…" : "Place order"}
            </button>
          </form>
        )}
      </section>
    </div>
  );
}
