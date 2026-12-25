"use client";
import { useSyncExternalStore } from "react";
import type { LiveListing } from "@/lib/accounts/listings";

type Line = Pick<
  LiveListing,
  "id" | "stall_id" | "name" | "price_paise" | "quantity" | "unit"
>;
type Cart = { requestId: string; lines: Line[] };
const key = "haatloop.cart.v1";
const change = "haatloop:cart";
const empty = { requestId: "", lines: [] };
function snapshot() {
  try {
    return localStorage.getItem(key) ?? "";
  } catch {
    return "blocked";
  }
}
function subscribe(fn: () => void) {
  window.addEventListener("storage", fn);
  window.addEventListener(change, fn);
  return () => {
    window.removeEventListener("storage", fn);
    window.removeEventListener(change, fn);
  };
}
function parse(raw: string): Cart {
  if (!raw) return empty;
  try {
    const { requestId, lines } = JSON.parse(raw);
    if (
      typeof requestId === "string" &&
      Array.isArray(lines) &&
      lines.length <= 30 &&
      lines.every(
        (line) =>
          typeof line.id === "string" &&
          typeof line.name === "string" &&
          typeof line.unit === "string" &&
          typeof line.stall_id === "string" &&
          line.stall_id === lines[0].stall_id &&
          Number.isInteger(line.quantity) &&
          line.quantity > 0 &&
          line.quantity <= 9999 &&
          Number.isInteger(line.price_paise) &&
          line.price_paise > 0 &&
          line.price_paise <= 9999999,
      )
    )
      return { requestId, lines };
  } catch {
    /* Ignore invalid or outdated browser data. */
  }
  return empty;
}
export function useBasket() {
  const raw = useSyncExternalStore(subscribe, snapshot, () => null);
  return raw === null ? null : parse(raw);
}
export function save(lines: Line[]) {
  try {
    if (lines.length)
      localStorage.setItem(
        key,
        JSON.stringify({ requestId: crypto.randomUUID(), lines }),
      );
    else localStorage.removeItem(key);
    window.dispatchEvent(new Event(change));
    return true;
  } catch {
    return false;
  }
}
export function clearPlaced(requestId: string) {
  if (requestId && parse(snapshot()).requestId === requestId) save([]);
}
export function add(item: LiveListing) {
  const { lines } = parse(snapshot());
  if (lines[0] && lines[0].stall_id !== item.stall_id)
    return "Order from one stall at a time. Finish or empty your cart first.";
  const current = lines.find((line) => line.id === item.id);
  if (
    current &&
    (current.price_paise !== item.price_paise ||
      current.unit !== item.unit ||
      current.name !== item.name)
  )
    return "Product details changed. Review your cart first.";
  if (current && current.quantity >= item.quantity)
    return "You already have all available stock in your cart.";
  if (!current && lines.length >= 30)
    return "Your cart holds up to 30 different items.";
  const { id, stall_id, price_paise, name, unit } = item;
  const next = current
    ? lines.map((line) =>
        line.id === id ? { ...line, quantity: line.quantity + 1 } : line,
      )
    : [...lines, { id, stall_id, price_paise, name, unit, quantity: 1 }];
  return save(next) ? null : "Allow browser storage to use your cart.";
}
