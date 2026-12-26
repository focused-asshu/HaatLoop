import { expect, test } from "vitest";
import { deliveryGuidance, dispatchStage } from "@/app/orders/delivery";

const slot = "2026-05-04T12:00:00Z";
const due = Date.parse(slot);

test("delivery queues only accept active delivery stages", () => {
  for (const key of ["pending", "accepted", "dispatched"])
    expect(dispatchStage(key)).toBe(key);
  for (const key of ["ready", "completed", "cancelled", ["pending"], undefined])
    expect(dispatchStage(key)).toBeUndefined();
});

test("dispatch changes buyer guidance and overdue handling is role specific", () => {
  expect(deliveryGuidance({ slot, status: "accepted" }, false, due)).toContain(
    "cancel until",
  );
  const order = { slot, status: "dispatched" } as const;
  expect(deliveryGuidance(order, false, due)).toContain("at the door");
  expect(deliveryGuidance(order, true, due + 1)).toContain("Call the buyer");
  expect(deliveryGuidance(order, false, due + 1)).toContain("Report an issue");
  expect(
    deliveryGuidance({ slot, status: "completed" }, false, due + 1),
  ).toBeNull();
});
