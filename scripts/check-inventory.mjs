import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

// Only generated local identities and an ephemeral PostgreSQL instance.
const db = new PGlite();
const user = (n) => "00000000-0000-4000-8000-00000000000" + n;
const applyAs = async (n, anonymous = false) =>
  db.exec(`set role authenticated;
set request.jwt.claim.sub='${user(n)}';
set request.jwt.claims='{"is_anonymous":${anonymous}}';`);
const rows = async (sql) => (await db.query(sql)).rows;
const denied = (sql) => assert.rejects(db.exec(sql), { code: "42501" });
const read = "select * from vendor_inventory";
const insert =
  "insert into vendor_inventory(name,unit,quantity,price_paise) values ('Tomatoes','kg',12,4000)";
const update =
  "update vendor_inventory set quantity=0, active=false where version=1 returning *";
const remove = "delete from vendor_inventory returning id";
async function blocked() {
  await denied(insert);
  for (const sql of [read, update, remove])
    assert.deepEqual(await rows(sql), []);
}
try {
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;
 create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 grant usage on schema auth to authenticated;`);
  const dir = new URL("../supabase/migrations/", import.meta.url);
  for (const file of readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    await db.exec(readFileSync(new URL(file, dir), "utf8"));
  }
  for (const [i, status] of [
    "approved",
    "approved",
    "pending",
    "rejected",
  ].entries()) {
    await db.exec(`insert into auth.users values ('${user(i + 1)}');
 insert into vendor_applications(owner_id,stall_name,market,city,state,pincode,phone,pickup,delivery,consent,status) values ('${user(i + 1)}','Test stall','Market','Panaji','Goa','403001','9000000000',true,false,true,'${status}')`);
  }
  await db.exec("set role anon");
  for (const sql of [read, insert, update, remove]) await denied(sql);
  await applyAs(1);
  const [item] = await rows(insert + " returning *");
  assert.equal(item.owner_id, user(1));
  assert.equal(item.version, 1);
  assert.equal(item.active, true);
  const feed = "select * from marketplace_listings";
  const profile =
    "insert into vendor_profiles(description,hours,is_open,pickup,delivery) values ('Test','Morning',true,true,false) on conflict(owner_id) do update set is_open=excluded.is_open";
  await db.exec(profile);
  await db.exec(profile);
  assert.deepEqual(await rows(feed), []);
  await db.exec("update vendor_inventory set published=true, category='fruit'");
  await db.exec("set role anon");
  await denied("select * from vendor_profiles");
  const visible = await rows(feed);
  assert.equal(visible.length, 1);
  assert.equal(visible[0].id, item.id);
  for (const field of ["phone", "owner_id", "pincode", "consent"])
    assert.ok(!(field in visible[0]));
  await applyAs(2);
  assert.deepEqual(await rows("select * from vendor_profiles"), []);
  await applyAs(3);
  await denied(profile);
  await applyAs(1);
  await db.exec("update vendor_profiles set is_open=false");
  assert.deepEqual(await rows(feed), []);
  await db.exec(profile);
  await denied(
    insert
      .replace("name,", "owner_id,name,")
      .replace("('Tomatoes'", `('${user(2)}','Tomatoes'`),
  );
  for (const field of ["id", "version", "owner_id", "updated_at"])
    await denied(`update vendor_inventory set ${field}=${field}`);
  for (const set of [
    "name='X'",
    "name=' Mango'",
    "name=repeat('X',61)",
    "name=E'One\\nTwo'",
    "unit='box'",
    "quantity=-1",
    "quantity=10000",
    "price_paise=0",
    "price_paise=10000000",
  ])
    await assert.rejects(db.exec("update vendor_inventory set " + set), {
      code: "23514",
    });
  await applyAs(2);
  for (const sql of [read, update, remove])
    assert.deepEqual(await rows(sql), []);
  for (const n of [3, 4]) {
    await applyAs(n);
    await blocked();
  }
  await applyAs(1, true);
  await blocked();
  await applyAs(1);
  const [edited] = await rows(update.replace("version=1", "version=2"));
  assert.deepEqual(await rows(feed), []);
  assert.equal(edited.version, 3);
  assert.equal(edited.quantity, 0);
  assert.equal(edited.active, false);
  assert.ok(edited.updated_at > item.updated_at);
  assert.deepEqual(await rows(update), []);
  await db.exec("reset role;update vendor_applications set status='rejected'");
  await applyAs(1);
  await blocked();
  await db.exec("reset role;update vendor_applications set status='approved'");
  await applyAs(1);
  assert.deepEqual(await rows(remove), [{ id: item.id }]);
  console.log(
    "Private inventory ownership, approval, validation and version checks passed",
  );
} finally {
  await db.close();
}
