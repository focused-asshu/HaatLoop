import type { Order } from "./accounts/order-model";
export function paymentsEnabled() {
  return (
    process.env.HAATLOOP_PAYMENTS === "razorpay" &&
    !!process.env.RAZORPAY_KEY_SECRET &&
    !!process.env.RAZORPAY_WEBHOOK_SECRET &&
    !!process.env.SUPABASE_SECRET_KEY &&
    !!process.env.RAZORPAY_KEY_ID?.startsWith(
      process.env.VERCEL_ENV === "production" ? "rzp_live_" : "rzp_test_",
    )
  );
}
export type LinkData = {
  id: string;
  reference_id: string;
  amount: number;
  amount_paid: number;
  currency: string;
  status: string;
  short_url: string;
};
export function resolveLink(order: Order, link: LinkData) {
  if (
    !/^plink_[a-zA-Z0-9]+$/.test(link.id) ||
    (order.payment_link_id && order.payment_link_id !== link.id) ||
    link.reference_id !== order.id ||
    link.currency !== "INR" ||
    link.amount !== order.total_paise ||
    order.payment_state !== "processing" ||
    !["ready", "dispatched"].includes(order.status)
  )
    throw Error();
  if (link.status === "paid" && link.amount_paid === link.amount) return "paid";
  if (link.amount_paid !== 0) throw Error();
  if (["cancelled", "expired"].includes(link.status)) return "offline";
  const url = new URL(link.short_url);
  if (
    link.status !== "created" ||
    url.protocol !== "https:" ||
    !["rzp.io", "rzp.io.in", "razorpay.com"].includes(url.hostname)
  )
    throw Error();
  return "processing";
}
