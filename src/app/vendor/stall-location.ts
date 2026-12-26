"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { getStore } from "@/lib/accounts/server";
import { mode, readSession } from "@/lib/accounts/session";
import { accountClient } from "@/lib/accounts/supabase";

export type Pin = { latitude: number; longitude: number };

export async function currentPin(): Promise<Pin | null | undefined> {
  if (mode() !== "supabase") return;
  const session = readSession(await cookies());
  if (!session) return;
  // The RPC only returns the authenticated vendor's own approved stall.
  const { data, error } =
    await accountClient(session).rpc("get_stall_location");
  if (error) return;
  return data?.[0]?.latitude != null ? data[0] : null;
}

export async function updatePin(pin: Pin | null) {
  if (
    pin !== null &&
    (!Number.isFinite(pin?.latitude) ||
      !Number.isFinite(pin?.longitude) ||
      Math.abs(pin.latitude) > 90 ||
      Math.abs(pin.longitude) > 180)
  )
    return false;
  if (mode() !== "supabase") return false;
  const session = readSession(await cookies());
  const store = await getStore();
  if (
    !session ||
    !store ||
    (await store.application(session))?.status !== "approved"
  )
    return false;
  const { error } = await accountClient(session).rpc("set_stall_location", {
    lat: pin?.latitude ?? null,
    lng: pin?.longitude ?? null,
  });
  if (error) return false;
  revalidatePath("/vendor");
  revalidatePath("/marketplace");
  return true;
}
