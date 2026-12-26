import { expect, test } from "vitest";
import { stallAnalytics } from "@/lib/accounts/analytics";

const order = {
  created_at: "2026-12-01T08:00:00Z",
  items: [{ id: "a", unit: "kg", name: "Bean", quantity: 2, price_paise: 100 }],
  total_paise: 200,
  status: "completed",
  method: "pickup",
} as const;
const entry = { ...order, items: [...order.items] };
const now = Date.parse("2026-12-08T08:00:00Z");

test("completed order value excludes unfulfilled requests and groups produce by unit", () => {
  expect(
    stallAnalytics(
      [
        entry,
        { ...entry, method: "delivery" },
        { ...entry, status: "cancelled" },
        { ...entry, status: "expired" },
        { ...entry, status: "dispatched" },
      ],
      7,
      now,
    ),
  ).toEqual({
    total: 5,
    open: 1,
    closed: 2,
    completed: 2,
    value: 400,
    average: 200,
    pickup: 1,
    delivery: 1,
    top: [["Bean · kg", 400]],
  });
});
test("older and future orders leave empty totals", () => {
  const summary = stallAnalytics(
    [entry, { ...entry, created_at: "2027-01-01" }],
    7,
    now + 1,
  );
  expect(summary).toMatchObject({ total: 0, average: 0, top: [] });
});
