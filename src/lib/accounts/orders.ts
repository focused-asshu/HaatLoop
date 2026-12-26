"use server";
import { cookies } from "next/headers";
import { redirect, notFound } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getStore } from "./server";
import { mode, readSession } from "./session";
import { parseOrder, uuid, type Order } from "./order-model";
async function access(vendor: boolean) {
  const session = readSession(await cookies());
  const store = await getStore();
  if (!session || !store) return null;
  const user = await store.user(session);
  if (!user) return null;
  if (vendor && (await store.application(session))?.status !== "approved")
    return null;
  if (mode() === "local") {
    const { database } = await import("./local");
    const { localOrders } = await import("./local-orders");
    return { local: localOrders(database(), user.id) };
  }
  const { accountClient } = await import("./supabase");
  return { client: accountClient(session), id: user.id };
}
function refresh() {
  for (const path of [
    "/orders",
    "/vendor/orders",
    "/marketplace",
    "/cart",
    "/vendor",
  ])
    revalidatePath(path);
}
export async function placeOrder(_: { error: string }, form: FormData) {
  const input = parseOrder(form);
  if (!input)
    return {
      error:
        "Check your cart, mobile number and address. Choose a time between one hour and seven days from now.",
    };
  let id: string;
  try {
    const a = await access(false);
    if (!a)
      return {
        error:
          "Sign in before placing an order. Your cart stays on this device.",
      };
    if (a.local) id = a.local.place(input);
    else {
      const { data, error } = await a.client.rpc("place_order", input);
      if (error || !uuid.test(data)) throw Error();
      id = data;
    }
  } catch {
    return {
      error:
        "We couldn’t confirm the order. Check My orders before retrying, then refresh your cart to check prices and availability.",
    };
  }
  refresh();
  redirect("/orders?placed=" + id);
}
export async function orderList(vendor: boolean): Promise<Order[]> {
  const a = await access(vendor);
  if (!a) {
    if (vendor) notFound();
    redirect("/account");
  }
  if (a.local) return a.local.list(vendor);
  const { data, error } = await a.client
    .from("orders")
    .select("*")
    .eq(vendor ? "owner_id" : "buyer_id", a.id)
    .order("created_at", { ascending: false });
  if (error) throw new Error("Unable to load orders");
  return data as Order[];
}
export async function changeOrder(form: FormData) {
  const id = String(form.get("id")),
    next = String(form.get("next"));
  const vendor = next !== "cancelled" || form.get("vendor") === "yes";
  const path = vendor ? "/vendor/orders" : "/orders";
  let ok = false;
  try {
    const a = await access(vendor);
    if (
      a &&
      uuid.test(id) &&
      [
        "accepted",
        "ready",
        "dispatched",
        "completed",
        "rejected",
        "cancelled",
      ].includes(next)
    ) {
      if (a.local) a.local.change(id, next);
      else {
        const { error } = await a.client.rpc("change_order", {
          order_id: id,
          next_status: next,
        });
        if (error) throw Error();
      }
      ok = true;
    }
  } catch {
    ok = false;
  }
  refresh();
  redirect(path + (ok ? "?updated=1" : "?failed=1"));
}
