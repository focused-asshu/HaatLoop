"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getStore } from "@/lib/accounts/server";
import { mode, readSession } from "@/lib/accounts/session";
import { accountClient } from "@/lib/accounts/supabase";
import { uuid } from "@/lib/accounts/order-model";
import { application, type Rider } from "./profile";

async function access(reviewer = false) {
  if (mode() !== "supabase") return null;
  const session = readSession(await cookies());
  const store = await getStore();
  if (
    !session ||
    !store ||
    !(await store.user(session)) ||
    (reviewer && !(await store.isReviewer(session)))
  )
    return null;
  return accountClient(session);
}
export async function riderProfile(): Promise<Rider | null | undefined> {
  const client = await access();
  if (!client) redirect("/account");
  const { data, error } = await client.rpc("rider_profile");
  if (error) return;
  return data?.[0] ?? null;
}
export async function reviews(): Promise<(Rider & { id: string })[] | null> {
  const client = await access(true);
  if (!client) return null;
  const { data, error } = await client.rpc("review_riders");
  return error ? null : data;
}
function finish(saved: boolean, review = false): never {
  if (saved) {
    revalidatePath("/rider");
    revalidatePath("/admin");
    revalidatePath("/vendor/orders");
  }
  const outcome = saved ? "saved" : "failed";
  redirect(
    review ? "/admin?rider=" + outcome + "#riders" : "/rider?result=" + outcome,
  );
}
export async function apply(form: FormData) {
  const input = application(form);
  const client = await access();
  if (!input || !client) finish(false);
  const { error, data } = await client.rpc("apply_rider", input);
  finish(!error && data !== false);
}
export async function availability(form: FormData) {
  const enabled = form.get("enabled");
  const client = await access();
  if (!client || (enabled !== "yes" && enabled !== "no")) finish(false);
  const { error, data } = await client.rpc("rider_availability", {
    enabled: enabled === "yes",
  });
  finish(!error && data !== false);
}
export async function decideRider(form: FormData) {
  const rid = form.get("rid"),
    decision = form.get("decision");
  const client = await access(true);
  if (
    !client ||
    typeof rid !== "string" ||
    !uuid.test(rid) ||
    (decision !== "approve" && decision !== "decline")
  )
    finish(false, true);
  const { error, data } = await client.rpc("review_rider", {
    rid,
    approve: decision === "approve",
  });
  finish(!error && data !== false, true);
}
