import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
const rows = async (sql) => (await db.query(sql)).rows;
const claim = "select * from claim_order_emails()";
const finish = (row, delivered) =>
  `select finish_order_email('${row.id}',${row.attempts},${delivered}) as ok`;
const release = async () =>
  db.exec(`reset role;
  update private.order_email_outbox set available_at=now()-interval '1 second';
  set role service_role`);
try {
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
  create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,
    deleted_at timestamptz,is_anonymous boolean,banned_until timestamptz);
  create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
  grant usage on schema auth to authenticated;`);
  const dir = new URL("../supabase/migrations/", import.meta.url);
  const migrations = readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  const order = `insert into orders(id,request_id,buyer_id,owner_id,stall_name,market,city,items,method,slot,phone,address,total_paise)
  select gen_random_uuid(),gen_random_uuid(),b.id,s.id,'Secret Stall','Market','City','[]','delivery',now(),'9000000000','Private home address',100
  from auth.users b,auth.users s where b.email='buyer@example.invalid' and s.email='seller@example.invalid'`;
  for (const file of migrations) {
    if (file.endsWith("_order_email_outbox.sql")) {
      await db.exec(`insert into auth.users(id,email,email_confirmed_at) values
      (gen_random_uuid(),'buyer@example.invalid',now()),(gen_random_uuid(),'seller@example.invalid',null);
      insert into vendor_applications(owner_id,stall_name,market,city,state,pincode,phone,pickup,delivery,consent,status)
      select id,'Shop','Market','Pune','Maharashtra','411001','9000000000',true,true,true,'approved'
      from auth.users where email='seller@example.invalid';${order}`);
    }
    await db.exec(readFileSync(new URL(file, dir), "utf8"));
  }
  for (const role of ["anon", "authenticated"]) {
    await db.exec("set role " + role);
    for (const sql of [
      claim,
      "select finish_order_email(gen_random_uuid(),1,true)",
      "select * from private.order_email_outbox",
    ])
      await assert.rejects(db.exec(sql), { code: "42501" });
  }
  await db.exec("set role service_role");
  assert.deepEqual(await rows(claim), []);
  await db.exec(`reset role;begin;${order};rollback;set role service_role`);
  assert.deepEqual(await rows(claim), []);
  await db.exec(`reset role;${order};
  insert into order_events(order_id,recipient_id,message) select id,buyer_id,address from orders;
  set role service_role`);
  const first = await rows(claim);
  assert.equal(first.length, 1);
  const buyer = first[0];
  assert.equal(buyer.vendor, false);
  assert.equal(buyer.email, "buyer@example.invalid");
  assert.equal(buyer.message, "Order requested. Awaiting stall confirmation.");
  assert.equal(buyer.attempts, 1);
  assert.deepEqual(await rows(claim), []);
  await release();
  const [retry] = await rows(claim);
  assert.equal(retry.attempts, 2);
  assert.deepEqual(await rows(finish(buyer, true)), [{ ok: false }]);
  assert.deepEqual(await rows(finish(retry, true)), [{ ok: true }]);
  assert.deepEqual(await rows(finish(retry, false)), [{ ok: false }]);
  await db.exec(
    "reset role; update auth.users set email_confirmed_at=now();set role service_role",
  );
  for (let i = 1; i <= 5; i++) {
    const [seller] = await rows(claim);
    assert.equal(seller.email, "seller@example.invalid");
    assert.equal(seller.vendor, true);
    assert.equal(seller.attempts, i);
    assert.deepEqual(await rows(finish(seller, false)), [{ ok: true }]);
    assert.deepEqual(await rows(claim), []);
    await release();
  }
  assert.deepEqual(await rows(claim), []);
  await db.exec(
    `reset role;${order};update order_events set created_at=now()-interval '2 hours';set role service_role`,
  );
  assert.deepEqual(await rows(claim), []);
  console.log(
    "Order email privacy, verification, rollback, leases, retries and age cutoff passed",
  );
} finally {
  await db.close();
}
