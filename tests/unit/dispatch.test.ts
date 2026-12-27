import { expect, it } from "vitest";
import { indiaTime, parseDispatch } from "@/app/orders/dispatch-model";
const oid = "abca0000-0000-4000-8000-000000000010";
const rid = "abca0000-0000-4000-8000-000000000011";
function command(decision: string, extra: Record<string, string> = {}) {
  const form = new FormData();
  for (const [key, value] of Object.entries({ oid, decision, ...extra }))
    form.set(key, value);
  return parseDispatch(form);
}
it("allows explicit assignment and removal only with valid identifiers", () => {
  expect(command("offer", { rid })).toEqual({
    rpc: "assign_rider",
    args: { oid, rid },
  });
  expect(command("remove", { rid })).toEqual({
    rpc: "assign_rider",
    args: { oid, rid: null },
  });
  expect(command("offer")).toBeNull();
  expect(command("decline", { oid: "bogus" })).toBeNull();
  expect(command("approve")).toBeNull();
});
it("requires bounded minute estimates and displays the delivery date in India", () => {
  for (const decision of ["dispatch", "eta"]) {
    for (const minutes of ["", "-1", "181", "3.5", "NaN"])
      expect(command(decision, { minutes })).toBeNull();
    expect(command(decision, { minutes: "18" })).toEqual({
      rpc: "rider_action",
      args: { oid, decision, minutes: 18 },
    });
  }
  expect(command("complete", { minutes: "15" })?.args).toEqual({
    oid,
    decision: "complete",
    minutes: null,
  });
  expect(indiaTime("2026-11-01T19:00:00Z")).toMatch(/2 Nov 2026.*12:30.*IST/);
});
