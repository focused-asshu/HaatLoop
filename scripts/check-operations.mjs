import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
const user = (n) => "00000000-0000-4000-8000-00000000000" + n;
const as = (n, guest = false) =>
  db.exec(`set role authenticated;
set request.jwt.claim.sub='${user(n)}';
set request.jwt.claims='{"is_anonymous":${guest}}'`);
const rows = async (sql) => (await db.query(sql)).rows;
const denied = (sql) => assert.rejects(db.exec(sql), { code: "42501" });
const stock = async () =>
  (
    await rows(
      "select quantity,held_quantity from vendor_inventory order by id",
    )
  )[0];
const product = (n, quantity = 2) => ({
  id: user(n),
  quantity,
  price_paise: 4000,
});
const checkout = (
  lines = [product(1)],
  method = "pickup",
  request = randomUUID(),
  hours = 4,
  address = "",
) =>
  `select place_order('${JSON.stringify(lines)}','${method}',now()+interval '${hours} hours','9000000000','${address}','${request}') as id`;
const change = (id, status) => `select change_order('${id}','${status}')`;
try {
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
 create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 grant usage on schema auth to authenticated;`);
  const dir = new URL("../supabase/migrations/", import.meta.url);
  for (const file of readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort())
    await db.exec(readFileSync(new URL(file, dir), "utf8"));
  for (const n of [1, 2, 3]) {
    await db.exec(`insert into auth.users values ('${user(n)}')`);
    if (n === 3) continue;
    await db.exec(`insert into vendor_applications(owner_id,stall_name,market,city,state,pincode,phone,pickup,delivery,consent,status)
  values ('${user(n)}','Shop','Market','Pune','Maharashtra','411001','9000000000',true,true,true,'approved');
  insert into vendor_profiles(owner_id,is_open,pickup,delivery) values ('${user(n)}',true,true,true);
  insert into vendor_inventory(id,owner_id,name,unit,quantity,price_paise,published)
  values ('${user(n)}','${user(n)}','Tomatoes','kg',6,4000,true)`);
  }
  await db.exec(
    `insert into private.reviewers values ('${user(2)}'),('${user(1)}')`,
  );
  const expire = "select expire_orders() as n";
  const events = "select message from order_events where read_at is null";
  const metrics = "select order_metrics() as stats";
  await db.exec("set role anon");
  for (const sql of [
    events,
    metrics,
    "select * from disputes",
    "select mark_notifications_read()",
  ])
    await denied(sql);
  await as(3);
  const [{ id }] = await rows(checkout());
  assert.equal((await rows(events)).length, 1);
  await db.exec("select mark_notifications_read()");
  assert.deepEqual(await rows(events), []);
  await denied(metrics);
  await db.exec(
    "reset role;update orders set created_at=now()-interval '31 minutes'",
  );
  await as(1);
  assert.equal((await rows(events)).length, 1);
  await assert.rejects(db.exec(change(id, "accepted")), { code: "P0001" });
  await db.exec("set role anon");
  await assert.rejects(db.exec(expire), { code: "42501" });
  await db.exec("reset role");
  assert.deepEqual(await rows(expire), [{ n: 1 }]);
  assert.deepEqual(await rows(expire), [{ n: 0 }]);
  await as(1);
  assert.deepEqual(await stock(), { quantity: 6, held_quantity: 0 });
  assert.equal((await rows(events)).length, 2);
  for (const n of [1, 3]) {
    await as(3);
    const [order] = await rows(checkout());
    await as(1);
    await db.exec(change(order.id, "accepted"));
    await assert.rejects(db.exec("delete from vendor_inventory"), {
      code: "P0001",
    });
    await as(n);
    await db.exec(change(order.id, "cancelled"));
    await assert.rejects(db.exec(change(order.id, "cancelled")), {
      code: "P0001",
    });
    await as(1);
    assert.deepEqual(await stock(), { quantity: 6, held_quantity: 0 });
  }
  const open = `select open_dispute('${id}','Reservation expired unexpectedly') as ticket`;
  await as(2);
  await denied(open);
  await as(3);
  await assert.rejects(db.exec(`select open_dispute('${id}','   tiny     ')`), {
    code: "23514",
  });
  const [{ ticket }] = await rows(open);
  await assert.rejects(db.exec(open), { code: "23505" });
  const resolve = `select resolve_dispute('${ticket}','resolved','Explained the confirmation deadline')`;
  await denied(resolve);
  await denied("update disputes set status='resolved'");
  await as(1);
  await denied(resolve);
  await as(2);
  assert.deepEqual(await rows(events), []);
  assert.equal((await rows(metrics))[0].stats.open_disputes, 1);
  await db.exec(resolve);
  await denied(resolve);
  assert.deepEqual((await rows(metrics))[0].stats, {
    pending: 0,
    active: 0,
    completed: 0,
    expired: 1,
    open_disputes: 0,
  });
  await as(3);
  assert.equal(
    (await rows("select status from disputes"))[0].status,
    "resolved",
  );
  assert.equal((await rows(events)).length, 9);
  console.log(
    "Expiry, accepted cancellation, notifications, disputes and reviewer metrics passed",
  );
} finally {
  await db.close();
}
