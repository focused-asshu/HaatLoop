import { expect, it } from "vitest";
import { resolveLink } from "@/lib/payment";
import type { Order } from "@/lib/accounts/order-model";
const o = {
  id: "test",
  total_paise: 2000,
  payment_state: "processing",
  status: "ready",
} as Order;
const link = {
  id: "plink_test",
  reference_id: "test",
  amount: 2000,
  amount_paid: 2000,
  status: "paid",
  currency: "INR",
  short_url: "https://rzp.io/i/test",
};
it("requires a matching fully paid link", () => {
  expect(resolveLink(o, link)).toBe("paid");
  for (const patch of [
    { amount_paid: 0 },
    { amount: 1 },
    { reference_id: "other" },
    { currency: "USD" },
  ])
    expect(() => resolveLink(o, { ...link, ...patch })).toThrow();
  expect(() =>
    resolveLink({ ...o, payment_link_id: "plink_other" }, link),
  ).toThrow();
});
it("only resumes trusted links and releases unpaid expired links", () => {
  const open = { ...link, status: "created", amount_paid: 0 };
  expect(resolveLink(o, open)).toBe("processing");
  expect(() =>
    resolveLink(o, { ...open, short_url: "https://example.org" }),
  ).toThrow();
  expect(resolveLink(o, { ...open, status: "expired" })).toBe("offline");
});
