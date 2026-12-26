"use client";

import Link from "next/link";
import { Produce, type ProduceKind } from "@/components/brand/produce";
import { useActionState, useState } from "react";
import { placeOrder } from "@/lib/accounts/orders";
import type { LiveListing } from "@/lib/accounts/listings";
import { formatINR } from "@/lib/currency";
import { save, useBasket } from "./basket";
import styles from "./cart.module.css";

type Listing = Omit<LiveListing, "photo" | "state" | "description">;
function artwork(name: string, category?: string): ProduceKind {
  const key = name.toLowerCase();
  for (const kind of [
    "tomato",
    "chilli",
    "brinjal",
    "lemon",
    "onion",
    "potato",
  ] as const)
    if (key.includes(kind)) return kind;
  return category === "fruit" ? "lemon" : "greens";
}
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
      <div className={styles.empty}>
        <div className={styles.basket} aria-hidden="true">
          <Produce kind="brinjal" />
          <Produce kind="greens" />
          <Produce kind="tomato" />
          <Produce kind="lemon" />
          <svg viewBox="0 0 240 112">
            <path fill="#164b35" d="M9 9h222l-28 91H37z" />
            <path
              stroke="#f6ba49"
              strokeWidth="5"
              d="M40 15l20 83m20-83 10 83m30-83v83m40-83-10 83m50-83-20 83M20 39h200M30 70h180"
            />
            <rect width="240" height="14" rx="7" fill="#164b35" />
          </svg>
        </div>
        <div>
          <h2>Your cart is empty.</h2>
          <p>
            Choose produce from one stall at a time. You can request pickup or
            home delivery where offered.
          </p>
          <Link className="button" href="/marketplace">
            Browse marketplace <span aria-hidden="true">→</span>
          </Link>
        </div>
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
        <div className={styles.heading}>
          <p className="eyebrow">01 / Your selection</p>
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
        </div>
        {rows.map(({ line, current, changed }) => (
          <article key={line.id} className={styles.line}>
            <div className={styles.product}>
              <div className={styles.art}>
                <Produce kind={artwork(line.name, current?.category)} />
              </div>
              <div>
                <h3>{line.name}</h3>
                <span>
                  {formatINR(line.price_paise)} / {line.unit}
                </span>
              </div>
              <strong key={line.quantity}>
                {formatINR(line.price_paise * line.quantity)}
              </strong>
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
        <div className={styles.subtotal} aria-live="polite">
          <strong>
            Subtotal · {rows.length} {rows.length === 1 ? "item" : "items"}
          </strong>
          <strong>{formatINR(total)}</strong>
        </div>
        {shop}
      </section>
      <section className={styles.panel}>
        <div className={styles.heading}>
          <p className="eyebrow">02 / Time &amp; handoff</p>
          <h2>Checkout</h2>
        </div>
        {!ready || !stall ? (
          <p>Resolve the changes in your cart before placing an order.</p>
        ) : !stall.pickup && !stall.delivery ? (
          <p role="alert">This stall has paused pickup and delivery.</p>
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
              <span className={styles.method}>
                <svg
                  key={deliver ? "delivery" : "pickup"}
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  width="22"
                  height="22"
                  stroke="currentColor"
                  fill="none"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  {deliver ? (
                    <path d="M2 16V5h12v11H8M14 9h4l4 5v2h-1M2 16h2m10 0h3M8 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0m13 0a2 2 0 1 1-4 0 2 2 0 1 1 4 0" />
                  ) : (
                    <path d="M4 12v9h16v-9M4 4h16l2 5a2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0zM9 21v-6h6v6" />
                  )}
                </svg>
                <select
                  name="method"
                  aria-describedby="handoff-details"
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
              </span>
            </label>
            <p id="handoff-details" aria-live="polite">
              {deliver
                ? "The stall needs to confirm it can deliver to your address at the requested time."
                : `Wait for confirmation before heading to ${stall.stall_name} at ${stall.market}, ${stall.city}.`}
              {!stall.delivery && " This stall offers pickup only."}
              {!stall.pickup && " This stall offers delivery only."}
            </p>
            <label>
              Requested {deliver ? "delivery" : "pickup"} time (IST)
              <input
                name="time"
                aria-describedby="time-details"
                type="datetime-local"
                required
                min={ist(now + 3660000)}
                max={ist(now + 604800000)}
                value={time}
                onChange={(e) => setTime(e.target.value)}
              />
            </label>
            <p id="time-details">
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
              <label className={styles.address}>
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
              to fulfil this order.
            </p>
            <div className={styles.summary} aria-live="polite">
              {Number.isFinite(slot) && (
                <p>
                  Requested {deliver ? "delivery" : "pickup"} ·{" "}
                  {new Date(slot).toLocaleString("en-IN", {
                    timeZone: "Asia/Kolkata",
                    day: "numeric",
                    month: "short",
                    hour: "numeric",
                    minute: "2-digit",
                    hour12: true,
                  })}{" "}
                  IST
                </p>
              )}
              <div className={styles.row}>
                <span>Produce subtotal</span>
                <span>{formatINR(total)}</span>
              </div>
              <div className={styles.row}>
                <span>HaatLoop {deliver ? "delivery" : "pickup"} fee</span>
                <span>{formatINR(0)}</span>
              </div>
              <div className={styles.payment}>
                <span>Pay {deliver ? "on delivery" : "at pickup"}</span>
                <strong>{formatINR(total)}</strong>
              </div>
            </div>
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
