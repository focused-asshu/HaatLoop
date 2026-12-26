import { createClient } from "@supabase/supabase-js";
import { site } from "@/config/site";
import { uuid, type Order } from "./accounts/order-model";
import { paymentsEnabled, resolveLink, type LinkData } from "./payment";
async function provider(path: string, body?: object) {
  const key = Buffer.from(
    process.env.RAZORPAY_KEY_ID + ":" + process.env.RAZORPAY_KEY_SECRET,
  ).toString("base64");
  const response = await fetch(
    "https://api.razorpay.com/v1/payment_links" + path,
    {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: "Basic " + key,
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    },
  );
  if (!response.ok) throw Error();
  return response.json();
}
export async function reconcile(
  id: string,
  actor?: { id: string; vendor: boolean },
) {
  if (!paymentsEnabled() || !uuid.test(id)) throw Error();
  const db = createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const { data } = await db
    .from("orders")
    .select(
      "id,buyer_id,owner_id,status,total_paise,payment_state,payment_link_id",
    )
    .eq("id", id)
    .single();
  const order = data as Order | null;
  if (
    !order ||
    (actor && order[actor.vendor ? "owner_id" : "buyer_id"] !== actor.id)
  )
    throw Error();
  if (
    order.payment_state === "paid" ||
    (order.payment_link_id && order.payment_state === "offline")
  )
    return;
  if (
    !["ready", "dispatched"].includes(order.status) ||
    order.total_paise < 100
  )
    throw Error();
  if (order.payment_state === "offline") {
    if (!actor || actor.vendor) throw Error();
    const claim = await db
      .from("orders")
      .update({ payment_state: "processing" })
      .eq("id", id)
      .eq("payment_state", "offline")
      .is("payment_link_id", null)
      .in("status", ["ready", "dispatched"])
      .select("id")
      .single();
    if (!claim.data) throw Error();
    order.payment_state = "processing";
  }
  let link: LinkData | undefined;
  if (order.payment_link_id)
    link = await provider("/" + encodeURIComponent(order.payment_link_id));
  else {
    const result = await provider("?reference_id=" + id);
    if (!Array.isArray(result.payment_links) || result.payment_links.length > 1)
      throw Error();
    link = result.payment_links[0];
    if (!link && actor && !actor.vendor)
      link = await provider("", {
        reference_id: id,
        amount: order.total_paise,
        currency: "INR",
        accept_partial: false,
        description: "HaatLoop order " + id.slice(0, 8),
        expire_by: Math.floor(Date.now() / 1000) + 1800,
        callback_url: site.url + "/orders",
        callback_method: "get",
        notify: { sms: false, email: false },
      });
  }
  if (!link) throw Error();
  const state = resolveLink(order, link);
  const saved = await db
    .from("orders")
    .update({ payment_state: state, payment_link_id: link.id })
    .eq("id", id)
    .eq("payment_state", "processing")
    .select("id")
    .single();
  if (!saved.data) throw Error();
  if (state === "processing" && actor && !actor.vendor) return link.short_url;
}
