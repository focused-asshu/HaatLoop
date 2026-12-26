import type { Order } from "@/lib/accounts/order-model";

export const dispatchStages = [
  ["pending", "To confirm"],
  ["accepted", "To dispatch"],
  ["dispatched", "On the way"],
] as const;

export function dispatchStage(value: unknown) {
  return dispatchStages.find(([key]) => key === value)?.[0];
}

export function deliveryGuidance(
  order: Pick<Order, "status" | "slot">,
  vendor: boolean,
  now: number,
) {
  if (order.status === "pending")
    return vendor
      ? "Check the route and confirm only if you can reach this address at the requested time."
      : "The stall is checking your requested time. You can cancel before dispatch.";
  if (order.status !== "accepted" && order.status !== "dispatched") return null;
  if (Date.parse(order.slot) < now)
    return vendor
      ? "Delivery time has passed. Call the buyer to agree on a new arrival time. Complete only after handoff."
      : "Delivery time has passed. If you haven’t received your order, use Report an issue below.";
  if (order.status === "accepted")
    return vendor
      ? "Verify the address and pack the order. Mark it out for delivery when it leaves the stall."
      : "Your time is confirmed. You can cancel until the stall dispatches your order.";
  return vendor
    ? "Call the buyer if you need directions. Confirm handoff before completing the delivery."
    : "Keep your phone nearby and check your produce at the door. The time shown is the agreed delivery time.";
}
