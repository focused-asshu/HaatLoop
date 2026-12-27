"use server";
import { revalidatePath } from "next/cache";
import { parseDispatch } from "./dispatch-model";
import { dispatchClient } from "./dispatch-server";

export async function changeDispatch(_: string, form: FormData) {
  const action = parseDispatch(form);
  if (!action) return "Check your selection or arrival estimate and try again.";
  try {
    const db = await dispatchClient();
    if (!db) return "Sign in again to manage deliveries.";
    const { error } = await db.rpc(action.rpc, action.args);
    if (error)
      return "Delivery could not be updated. Refresh to check the order and rider availability.";
  } catch {
    return "Couldn’t verify this change. Refresh before retrying.";
  }
  for (const path of [
    "/rider",
    "/vendor/orders",
    "/orders",
    "/vendor/analytics",
    "/notifications",
  ])
    revalidatePath(path);
  return "";
}
