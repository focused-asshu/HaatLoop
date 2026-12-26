"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getStore } from "@/lib/accounts/server";
import { readSession, mode } from "@/lib/accounts/session";
import { reconcile } from "@/lib/payment-server";
export async function pay(form: FormData) {
  const session = readSession(await cookies());
  const store = await getStore();
  const user =
    session && store && mode() === "supabase"
      ? await store.user(session)
      : null;
  if (!user) redirect("/account");
  const vendor = form.get("vendor") === "yes";
  const path = vendor ? "/vendor/orders" : "/orders";
  let url;
  try {
    url = await reconcile(String(form.get("id")), { id: user.id, vendor });
  } catch {
    redirect(path + "?payment=check");
  }
  redirect(url || path);
}
