import { createClient } from "@supabase/supabase-js";
import { mode } from "../src/lib/accounts/session.ts";
if (mode() !== "supabase")
  throw new Error(
    "Set HAATLOOP_AUTH=supabase, SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY for staging.",
  );
const url = new URL(process.env.SUPABASE_URL);
if (
  !/^[a-z0-9]+\.supabase\.co$/.test(url.hostname) ||
  url.origin + "/" !== url.href
)
  throw new Error("Expected a hosted Supabase project URL.");
const client = createClient(url.origin, process.env.SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
});
const checks = [
  ["stall pin editor", client.rpc("get_stall_location")],
  [
    "delivery location",
    client.rpc("locate_delivery", {
      oid: "00000000-0000-4000-8000-000000000001",
    }),
  ],
  ["disputes", client.from("disputes").select("id").limit(0)],
  ["notifications", client.from("order_events").select("id").limit(0)],
  ["orders", client.from("orders").select("id").limit(0)],
  [
    "private stall profiles",
    client.from("vendor_profiles").select("owner_id").limit(0),
  ],
  [
    "vendor applications",
    client.from("vendor_applications").select("owner_id").limit(0),
  ],
  ["reviewer membership", client.rpc("is_reviewer")],
  ["vendor inventory", client.from("vendor_inventory").select("id").limit(0)],
  [
    "review queue",
    client.rpc("review_applications").select("owner_id").limit(0),
  ],
];
for (const [name, request] of checks) {
  const { error, status } = await request;
  if (status !== 401 || error?.code !== "42501") {
    throw new Error(
      name +
        ": expected anonymous access denial (42501), received HTTP " +
        status +
        " / " +
        (error?.code ?? "no database code") +
        ". Check the project, key and migrations.",
    );
  }
  console.log("Anonymous access denied for " + name);
}
const { error } = await client
  .from("marketplace_listings")
  .select("id,category,photo,stall_name,latitude,longitude")
  .limit(0);
if (error) throw new Error("Marketplace read failed: " + error.code);
console.log("Public marketplace projection available");
