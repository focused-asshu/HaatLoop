"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getStore } from "./server";
import { mode, readSession } from "./session";
import { parseItem, type InventoryItem } from "./inventory-model";
import { productPhoto } from "./photo";

async function access() {
  const session = readSession(await cookies());
  if (!session) return null;
  const store = await getStore();
  const user = await store?.user(session);
  if (!user || !store) return null;
  const application = await store.application(session);
  if (application?.status !== "approved") return null;
  const stallName = application.stallName;
  if (mode() === "local") {
    const { database } = await import("./local");
    const { localInventory } = await import("./local-inventory");
    const { expireOrders } = await import("./local-operations");
    expireOrders(database());
    return {
      stallName,
      local: true as const,
      items: localInventory(database(), user.id),
    };
  }
  const { accountClient } = await import("./supabase");
  return {
    stallName,
    local: false as const,
    items: accountClient(session).from("vendor_inventory"),
  };
}
export async function inventoryState() {
  const a = await access();
  if (!a) return null;
  const { local, stallName } = a;
  if (a.local) return { local, stallName, items: a.items.list() };
  const { data, error } = await a.items
    .select(
      "id,name,unit,quantity,pricePaise:price_paise,active,version,category,published,photo",
    )
    .order("updated_at", { ascending: false })
    .order("id", { ascending: false });
  if (error) throw new Error("Inventory unavailable");
  return { local, stallName, items: data as InventoryItem[] };
}
async function mutate(form: FormData, remove: boolean) {
  const a = await access();
  if (!a) return "failed";
  const id = form.get("id"),
    version = Number(form.get("version"));
  const existing =
    typeof id === "string" &&
    /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id) &&
    Number.isSafeInteger(version) &&
    version > 0;
  if ((remove || form.has("id") || form.has("version")) && !existing)
    return "invalid";
  if (remove && existing) {
    if (a.local) return a.items.remove(id, version) ? "removed" : "failed";
    const { data, error } = await a.items
      .delete()
      .eq("id", id)
      .eq("version", version)
      .select("id")
      .single();
    return !error && data ? "removed" : "failed";
  }
  const input = parseItem(form);
  if (!input) return "invalid";
  try {
    const photo = await productPhoto(form);
    if (photo !== undefined) input.photo = photo;
  } catch {
    return "photo";
  }
  if (a.local)
    return a.items.save(
      input,
      existing ? id : undefined,
      existing ? version : undefined,
    )
      ? "saved"
      : "failed";
  const { pricePaise, ...fields } = input;
  const row = { ...fields, price_paise: pricePaise };
  const query = existing
    ? a.items.update(row).eq("id", id).eq("version", version)
    : a.items.insert(row);
  const { data, error } = await query.select("id").single();
  return !error && data ? "saved" : "failed";
}
async function submit(form: FormData, remove: boolean) {
  const result = await mutate(form, remove).catch(() => "failed");
  revalidatePath("/vendor");
  revalidatePath("/marketplace");
  redirect("/vendor?result=" + result);
}
export async function saveItem(form: FormData) {
  await submit(form, false);
}
export async function removeItem(form: FormData) {
  await submit(form, true);
}
