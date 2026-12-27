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
  await db.exec("set role anon");
  await denied("select * from orders");
  await denied("select public.get_stall_location()");
  await denied(`select public.locate_delivery('${user(1)}')`);
  await denied(checkout());
  assert.equal(
    (await rows("select distinct stall_id from marketplace_listings")).length,
    2,
  );
  await as(1);
  await db.exec("select set_stall_location(20.2,85.8)");
  await db.exec("set role anon");
  assert.equal(
    (
      await rows(
        "select latitude from marketplace_listings where latitude=20.2",
      )
    ).length,
    1,
  );
  await as(3);
  await denied("select set_stall_location(10,20)");
  assert.deepEqual(await rows("select * from get_stall_location()"), []);
  await as(1);
  await db.exec("select set_stall_location(null,null)");
  assert.deepEqual(
    await rows("select * from marketplace_listings where latitude is not null"),
    [],
  );
  await assert.rejects(db.exec(checkout()), { code: "P0001" });
  await as(3, true);
  await denied(checkout());
  await as(3);
  for (const sql of [
    checkout([]),
    checkout([product(1), product(1)]),
    checkout([product(1), product(2)]),
    checkout([product(1, 7)]),
    checkout([{ ...product(1), price_paise: 1 }]),
    checkout(undefined, "pickup", undefined, 0),
    checkout(undefined, "delivery"),
    checkout(undefined, "pickup", undefined, 169),
  ])
    await assert.rejects(db.exec(sql), { code: "P0001" });
  const request = checkout();
  const [{ id }] = await rows(request);
  assert.deepEqual(await rows(request), [{ id }]);
  assert.equal(
    Number((await rows("select total_paise from orders"))[0].total_paise),
    8000,
  );
  await denied("update orders set status='accepted'");
  await assert.rejects(db.exec(change(id, "accepted")), { code: "P0001" });
  await as(2);
  assert.deepEqual(await rows("select * from orders"), []);
  await assert.rejects(db.exec(change(id, "accepted")), { code: "P0001" });
  await as(1);
  assert.deepEqual(await stock(), { quantity: 4, held_quantity: 2 });
  await denied("update vendor_inventory set held_quantity=0");
  await assert.rejects(db.exec("delete from vendor_inventory"), {
    code: "P0001",
  });
  await assert.rejects(db.exec("update vendor_inventory set unit='piece'"), {
    code: "P0001",
  });
  await assert.rejects(db.exec("update vendor_inventory set quantity=9999"), {
    code: "23514",
  });
  await as(3);
  await db.exec(change(id, "cancelled"));
  await assert.rejects(db.exec(change(id, "cancelled")), { code: "P0001" });
  const [reject] = await rows(checkout());
  await as(1);
  await db.exec(change(reject.id, "rejected"));
  assert.deepEqual(await stock(), { quantity: 6, held_quantity: 0 });
  for (const method of ["pickup", "delivery"]) {
    await as(3);
    const [order] = await rows(
      checkout(
        undefined,
        method,
        undefined,
        4,
        method === "delivery" ? "Test Road 10" : "",
      ),
    );
    await as(1);
    await db.exec(change(order.id, "accepted"));
    await assert.rejects(db.exec(change(order.id, "completed")), {
      code: "P0001",
    });
    await db.exec(
      change(order.id, method === "pickup" ? "ready" : "dispatched"),
    );
    if (method === "pickup") {
      await denied(
        `update orders set payment_state='paid' where id='${order.id}'`,
      );
      await db.exec(
        `reset role; update orders set payment_state='processing' where id='${order.id}'`,
      );
      await as(1);
      await assert.rejects(db.exec(change(order.id, "completed")), {
        code: "23514",
      });
      await db.exec(
        `reset role; update orders set payment_state='paid',payment_link_id='plink_Test' where id='${order.id}'`,
      );
      await as(1);
    }
    const publish = `select report_delivery('${order.id}',20,85,5)`;
    const read = `select * from locate_delivery('${order.id}')`;
    if (method === "delivery") {
      await db.exec(publish);
      await as(2);
      await denied(publish);
      assert.deepEqual(await rows(read), []);
      await as(3);
      await denied(publish);
      assert.equal((await rows(read))[0].latitude, 20);
      await db.exec(
        "reset role; update private.delivery_positions set updated_at=now()-interval '61 seconds'",
      );
      await as(3);
      assert.deepEqual(await rows(read), []);
      await as(1);
      await db.exec(publish);
      await db.exec(`select report_delivery('${order.id}',null,null,null)`);
      await as(3);
      assert.deepEqual(await rows(read), []);
      await as(1);
      await db.exec(publish);
    } else await denied(publish);
    await db.exec(change(order.id, "completed"));
    await denied(publish);
    await db.exec("reset role");
    assert.deepEqual(
      await rows("select * from private.delivery_positions"),
      [],
    );
    await as(1);
  }
  assert.deepEqual(await stock(), { quantity: 2, held_quantity: 0 });
  await db.exec(
    `reset role; insert into private.reviewers values('${user(1)}')`,
  );
  await as(2);
  await db.exec("select apply_rider('Test Rider','9000000000','Pune')");
  await denied("select rider_availability(true)");
  await denied("select * from review_riders()");
  await as(1);
  assert.equal((await rows("select * from review_riders()")).length, 1);
  await db.exec(`select review_rider('${user(2)}',true)`);
  await as(2);
  await db.exec("select rider_availability(true)");
  await as(3);
  const job = (
    await rows(checkout(undefined, "delivery", undefined, 4, "Test Road 10"))
  )[0].id;
  await as(1);
  await db.exec(change(job, "accepted"));
  assert.equal(
    (await rows(`select * from available_riders('${job}')`)).length,
    1,
  );
  await db.exec(`select assign_rider('${job}','${user(2)}')`);
  await denied(change(job, "dispatched"));
  await as(2);
  assert.equal((await rows("select * from rider_jobs()"))[0].address, null);
  assert.deepEqual(await rows(`select * from orders where id='${job}'`), []);
  const act = (decision, minutes = 15) =>
    `select rider_action('${job}','${decision}',${minutes})`;
  await db.exec(act("accept"));
  const endpoint = "https://fcm.googleapis.com/test";
  await as(3);
  await db.exec(
    `select subscribe_push('${endpoint}','B'||repeat('a',86),repeat('x',22))`,
  );
  assert.equal(
    (await rows(`select has_push('${endpoint}') as ok`))[0].ok,
    true,
  );
  await as(2);
  assert.equal(
    (await rows(`select has_push('${endpoint}') as ok`))[0].ok,
    false,
  );
  assert.equal(
    (await rows("select * from rider_jobs()"))[0].address,
    "Test Road 10",
  );
  await assert.rejects(db.exec(act("dispatch", 0)));
  await db.exec(act("dispatch"));
  await db.exec(act("eta", 10));
  const send = `select report_delivery('${job}',20,85,5)`;
  await db.exec(send);
  await as(1);
  await denied(send);
  await denied(change(job, "completed"));
  await as(3);
  assert.equal(
    (await rows(`select * from locate_delivery('${job}')`)).length,
    1,
  );
  await as(2);
  await db.exec(act("complete"));
  assert.deepEqual(await rows("select * from rider_jobs()"), []);
  await db.exec("set role anon");
  await denied("select * from claim_push('wrong')");
  await db.exec("reset role");
  assert.equal((await rows("select * from private.push_jobs")).length, 3);
  await as(3);
  await db.exec(`select unsubscribe_push('${endpoint}')`);
  await db.exec("reset role");
  assert.deepEqual(await rows("select * from private.push_jobs"), []);
  console.log("Order isolation, stock holds, retries and transitions passed");
} finally {
  await db.close();
}
