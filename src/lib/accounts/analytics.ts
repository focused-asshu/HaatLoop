import type { Order } from "./order-model";

type Entry = Pick<
  Order,
  "created_at" | "status" | "method" | "items" | "total_paise"
>;

export function stallAnalytics(
  orders: Entry[],
  days: number,
  now = Date.now(),
) {
  const start = now - days * 86_400_000;
  const products = new Map<string, number>();
  let total = 0,
    completed = 0,
    delivery = 0,
    open = 0,
    value = 0;
  for (const order of orders) {
    const created = Date.parse(order.created_at);
    if (!(created >= start && created <= now)) continue;
    total++;
    if (order.status === "completed") {
      completed++;
      value += order.total_paise;
      if (order.method === "delivery") delivery++;
      for (const item of order.items) {
        const label = item.name + " · " + item.unit;
        products.set(
          label,
          (products.get(label) ?? 0) + item.quantity * item.price_paise,
        );
      }
    } else if (
      ["pending", "accepted", "ready", "dispatched"].includes(order.status)
    )
      open++;
  }
  return {
    total,
    completed,
    open,
    closed: total - completed - open,
    value,
    average: completed ? Math.round(value / completed) : 0,
    delivery,
    pickup: completed - delivery,
    top: [...products.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5),
  };
}
