"use server";
import { cookies } from "next/headers";
import { accountClient } from "@/lib/accounts/supabase";
import { readSession, mode } from "@/lib/accounts/session";
import { safeEndpoint, pushKey } from "@/lib/push";

export async function subscription(
  action: "enable" | "disable" | "check",
  url: string,
  p256?: string,
  auth_key?: string,
) {
  const session = readSession(await cookies());
  if (!session || mode() !== "supabase" || !safeEndpoint(url))
    throw Error("Subscription unavailable");
  const db = accountClient(session);
  if (action === "check") {
    const { data, error } = await db.rpc("has_push", { url });
    if (error) throw Error("Subscription unavailable");
    return data === true;
  }
  if (action === "disable") {
    const { error } = await db.rpc("unsubscribe_push", { url });
    return !error;
  }
  if (
    action !== "enable" ||
    !pushKey() ||
    !p256 ||
    !auth_key ||
    !/^B[A-Za-z0-9_-]{86}$/.test(p256) ||
    !/^[-_A-Za-z0-9]{22}$/.test(auth_key)
  )
    return false;
  const { error } = await db.rpc("subscribe_push", { url, p256, auth_key });
  return !error;
}
