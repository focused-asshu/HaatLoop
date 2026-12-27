import { uuid } from "@/lib/accounts/order-model";

export function parseDispatch(form: FormData) {
  const oid = String(form.get("oid"));
  const decision = String(form.get("decision"));
  if (!uuid.test(oid)) return null;
  if (decision === "remove")
    return { rpc: "assign_rider", args: { oid, rid: null } } as const;
  if (decision === "offer") {
    const rid = String(form.get("rid"));
    if (!uuid.test(rid)) return null;
    return { rpc: "assign_rider", args: { oid, rid } } as const;
  }
  if (!["accept", "decline", "dispatch", "eta", "complete"].includes(decision))
    return null;
  let minutes: number | null = null;
  if (decision === "dispatch" || decision === "eta") {
    minutes = Number(form.get("minutes"));
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 180) return null;
  }
  return { rpc: "rider_action", args: { oid, decision, minutes } } as const;
}

const time = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Kolkata",
});
export function indiaTime(value: string) {
  return time.format(new Date(value)) + " IST";
}
