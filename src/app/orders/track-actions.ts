"use server";
import { cookies } from "next/headers";
import { mode, readSession } from "@/lib/accounts/session";
import { accountClient } from "@/lib/accounts/supabase";
import { uuid } from "@/lib/accounts/order-model";
async function client(id: string) {
  if (mode() !== "supabase" || typeof id !== "string" || !uuid.test(id))
    return null;
  const session = readSession(await cookies());
  return session ? accountClient(session) : null;
}
export async function report(
  id: string,
  lat: number | null,
  lng: number | null,
  accuracy: number | null,
) {
  try {
    if (
      !(lat === null && lng === null && accuracy === null) &&
      ![lat, lng, accuracy].every(Number.isFinite)
    )
      return false;
    const db = await client(id);
    if (!db) return false;
    const { error } = await db.rpc("report_delivery", {
      oid: id,
      lat,
      lng,
      metres: accuracy,
    });
    return !error;
  } catch {
    return false;
  }
}
export async function locate(id: string): Promise<{
  latitude: number;
  longitude: number;
  accuracy: number;
  updated_at: string;
} | null> {
  try {
    const db = await client(id);
    if (!db) return null;
    const { data, error } = await db.rpc("locate_delivery", { oid: id });
    return error ? null : (data?.[0] ?? null);
  } catch {
    return null;
  }
}
