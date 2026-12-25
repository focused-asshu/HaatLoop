"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { getStore } from "./server";
import { mode, readSession } from "./session";

export type Profile = {
  description: string;
  hours: string;
  pickup: boolean;
  delivery: boolean;
  is_open: boolean;
};

async function access() {
  const session = readSession(await cookies());
  const store = await getStore();
  if (!session || !store) return null;
  const user = await store.user(session);
  if (!user) return null;
  const application = await store.application(session);
  if (application?.status !== "approved") return null;
  if (mode() === "local") {
    const { database } = await import("./local");
    const db = database();
    db.exec(`CREATE TABLE IF NOT EXISTS vendor_profiles (
      owner_id TEXT PRIMARY KEY REFERENCES applications(owner) ON DELETE CASCADE,
      description TEXT NOT NULL CHECK(length(description)<=400),
      hours TEXT NOT NULL CHECK(length(hours)<=100),
      is_open INTEGER NOT NULL DEFAULT 0 CHECK(is_open IN (0,1)),
      pickup INTEGER NOT NULL CHECK(pickup IN (0,1)),
      delivery INTEGER NOT NULL CHECK(delivery IN (0,1)),
      CHECK(pickup OR delivery)
    ) STRICT`);
    return { local: true as const, application, db, owner: user.id };
  }
  const { accountClient } = await import("./supabase");
  return {
    local: false as const,
    application,
    table: accountClient(session).from("vendor_profiles"),
  };
}

export async function profileState() {
  const accessState = await access();
  if (!accessState) return null;
  const { local, application } = accessState;
  const { stallName, market, city, state, pickup, delivery } = application;
  let profile: Profile = {
    description: "",
    hours: "",
    is_open: false,
    pickup,
    delivery,
  };
  if (accessState.local) {
    const row = accessState.db
      .prepare("SELECT * FROM vendor_profiles WHERE owner_id=?")
      .get(accessState.owner);
    if (row)
      profile = {
        description: String(row.description),
        hours: String(row.hours),
        is_open: !!row.is_open,
        pickup: !!row.pickup,
        delivery: !!row.delivery,
      };
  } else {
    const { data, error } = await accessState.table
      .select("description,hours,is_open,pickup,delivery")
      .maybeSingle();
    if (error) throw new Error("Stall profile unavailable");
    if (data) profile = data;
  }
  return { local, stallName, market, city, state, profile };
}

export async function saveProfile(
  _previous: { saved: boolean; message: string },
  form: FormData,
) {
  const description = form.get("description");
  const hours = form.get("hours");
  const pickup = form.get("pickup") === "on";
  const delivery = form.get("delivery") === "on";
  const is_open = form.get("is_open") === "on";
  if (!pickup && !delivery)
    return {
      saved: false,
      message: "Choose stall pickup, home delivery or both.",
    };
  if (
    typeof description !== "string" ||
    description.length > 400 ||
    typeof hours !== "string" ||
    hours.length > 100 ||
    description.includes("\0") ||
    hours.includes("\0")
  )
    return {
      saved: false,
      message: "Check your description and hours and try again.",
    };
  const profile = {
    description: description.trim(),
    hours: hours.trim(),
    is_open,
    pickup,
    delivery,
  };
  try {
    const target = await access();
    if (!target)
      return {
        saved: false,
        message: "Sign in with an approved vendor account.",
      };
    if (target.local) {
      const result = target.db
        .prepare(
          `INSERT INTO vendor_profiles(owner_id,description,hours,is_open,pickup,delivery)
        SELECT owner,?,?,?,?,? FROM applications WHERE owner=? AND status='approved'
        ON CONFLICT(owner_id) DO UPDATE SET description=excluded.description,hours=excluded.hours,
          is_open=excluded.is_open,pickup=excluded.pickup,delivery=excluded.delivery`,
        )
        .run(
          profile.description,
          profile.hours,
          Number(is_open),
          Number(pickup),
          Number(delivery),
          target.owner,
        );
      if (!result.changes) throw new Error("Stall no longer approved");
    } else {
      const { error } = await target.table
        .upsert(profile, { onConflict: "owner_id" })
        .select("is_open")
        .single();
      if (error) throw error;
    }
  } catch {
    return {
      saved: false,
      message: "We couldn’t save your profile. Please try again.",
    };
  }
  revalidatePath("/vendor/profile");
  revalidatePath("/vendor");
  revalidatePath("/marketplace");
  return { saved: true, message: "Stall profile saved." };
}
