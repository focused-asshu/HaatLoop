"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getStore } from "./server";
import { mode, readSession } from "./session";
import { uuid } from "./order-model";
import type { Dispute, OrderEvent, Metrics } from "./operations-model";

async function access(reviewer = false) {
  const session = readSession(await cookies());
  const store = await getStore();
  if (!session || !store) return null;
  const user = await store.user(session);
  if (!user || (reviewer && !(await store.isReviewer(session)))) return null;
  const userId = user.id;
  if (mode() === "local") {
    const { database } = await import("./local");
    const { localOperations } = await import("./local-operations");
    const db = database();
    return { userId, local: localOperations(db, userId), db };
  }
  const { accountClient } = await import("./supabase");
  return { userId, client: accountClient(session) };
}

export async function reviewOperations() {
  const a = await access(true);
  if (!a) return null;
  const { userId } = a;
  if (a.local) {
    const metrics = a.local.metrics();
    const disputes = a.local.disputes(true);
    const blockedOrderIds = a.db
      .prepare("select id from orders where buyer_id=? or owner_id=?")
      .all(userId, userId)
      .map((r) => String(r.id));
    return { metrics, disputes, userId, blockedOrderIds };
  }
  const [stats, cases, own] = await Promise.all([
    a.client.rpc("order_metrics"),
    a.client
      .from("disputes")
      .select("*")
      .order("created_at", { ascending: false }),
    a.client.from("orders").select("id"),
  ]);
  if (stats.error || cases.error || own.error) return null;
  return {
    metrics: stats.data as Metrics,
    disputes: cases.data as Dispute[],
    userId,
    blockedOrderIds: own.data.map((row) => String(row.id)),
  };
}

export async function myCases() {
  const a = await access();
  if (!a) return null;
  if (a.local) return { userId: a.userId, disputes: a.local.disputes(false) };
  const { data, error } = await a.client
    .from("disputes")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) return null;
  return { userId: a.userId, disputes: data as Dispute[] };
}

export async function notifications(): Promise<OrderEvent[] | null> {
  const a = await access();
  if (!a) return null;
  if (a.local) return a.local.events();
  const { data, error } = await a.client
    .from("order_events")
    .select("*")
    .eq("recipient_id", a.userId)
    .order("created_at", { ascending: false });
  if (error) throw Error("Notifications unavailable");
  return data as OrderEvent[];
}

function refresh() {
  for (const path of [
    "/orders",
    "/vendor/orders",
    "/admin",
    "/notifications",
    "/account",
  ])
    revalidatePath(path);
}
export async function markRead() {
  const a = await access();
  if (!a) redirect("/account");
  if (a.local) a.local.read();
  else if ((await a.client.rpc("mark_notifications_read")).error)
    redirect("/notifications?failed=1");
  refresh();
  redirect("/notifications");
}
function noteText(form: FormData, key: string) {
  const value = String(form.get(key) ?? "").trim();
  if (value.length < 10 || value.length > 500 || value.includes("\0"))
    throw Error("Invalid text");
  return value;
}
export async function openDispute(form: FormData) {
  const path = form.get("vendor") === "yes" ? "/vendor/orders" : "/orders";
  const history = form.get("history") === "yes" ? "view=history&" : "";
  let saved = false;
  try {
    const a = await access(),
      order_id = String(form.get("order_id")),
      reason = noteText(form, "reason");
    if (a && uuid.test(order_id)) {
      if (a.local) a.local.open(order_id, reason);
      else if ((await a.client.rpc("open_dispute", { order_id, reason })).error)
        throw Error();
      saved = true;
    }
  } catch {
    saved = false;
  }
  refresh();
  redirect(path + "?" + history + "case=" + (saved ? "saved" : "failed"));
}
export async function resolveDispute(form: FormData) {
  let saved = false;
  try {
    const a = await access(true),
      dispute_id = String(form.get("dispute_id")),
      decision = form.get("decision"),
      note = noteText(form, "note");
    if (
      a &&
      uuid.test(dispute_id) &&
      (decision === "resolved" || decision === "dismissed")
    ) {
      if (a.local) a.local.resolve(dispute_id, decision, note);
      else if (
        (await a.client.rpc("resolve_dispute", { dispute_id, decision, note }))
          .error
      )
        throw Error();
      saved = true;
    }
  } catch {
    saved = false;
  }
  refresh();
  redirect("/admin?case=" + (saved ? "saved" : "failed"));
}
