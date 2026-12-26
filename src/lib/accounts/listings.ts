import "server-only";
import { createHash } from "node:crypto";
import { connection } from "next/server";
import { mode } from "./session";

export type LiveListing = {
  latitude?: number | null;
  longitude?: number | null;
  stall_id: string;
  id: string;
  name: string;
  unit: string;
  quantity: number;
  price_paise: number;
  category: string;
  photo: string | null;
  stall_name: string;
  market: string;
  city: string;
  state: string;
  description: string;
  hours: string;
  pickup: boolean;
  delivery: boolean;
};

export async function liveListings(): Promise<LiveListing[] | null> {
  await connection();
  try {
    if (mode() === "disabled") return [];
    if (mode() === "supabase") {
      const { accountClient } = await import("./supabase");
      const { data, error } = await accountClient()
        .from("marketplace_listings")
        .select(
          "id,name,unit,quantity,price_paise,category,photo,stall_id,stall_name,market,city,state,description,hours,pickup,delivery,latitude,longitude",
        );
      return error ? null : (data as LiveListing[]);
    }
    const { database } = await import("./local");
    const db = database();
    if (
      !db
        .prepare(
          "select 1 from sqlite_master where type='table' and name='vendor_profiles'",
        )
        .get()
    )
      return [];
    const { ensureInventory } = await import("./local-inventory");
    ensureInventory(db);
    const { expireOrders } = await import("./local-operations");
    expireOrders(db);
    const rows = db
      .prepare(
        `select i.id,i.owner as stall_id,i.name,i.unit,i.quantity,i.pricePaise as price_paise,i.category,i.photo,
 a.stallName as stall_name,a.market,a.city,a.state,p.description,p.hours,p.pickup,p.delivery
 from vendor_inventory i join applications a on a.owner=i.owner join vendor_profiles p on p.owner_id=i.owner
 where a.status='approved' and p.is_open and i.published and i.active and i.quantity>0
 order by i.updated_at desc,i.id limit 30`,
      )
      .all();
    return rows.map((row) => ({
      ...row,
      stall_id: createHash("sha256").update(String(row.stall_id)).digest("hex"),
      pickup: !!row.pickup,
      delivery: !!row.delivery,
    })) as LiveListing[];
  } catch {
    return null;
  }
}
