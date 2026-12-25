import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { localStore } from "../src/lib/accounts/local.ts";
import { parseApplication } from "../src/lib/accounts/validation.ts";
import { mode } from "../src/lib/accounts/session.ts";

process.env.HAATLOOP_DB_PATH = ":memory:";
process.env.HAATLOOP_AUTH = "local";
process.env.VERCEL = "1";
assert.equal(mode(), "disabled");
const store = localStore();
const form = new FormData();
for (const [key, value] of Object.entries({
  stallName: "Test stall",
  market: "Market",
  state: "Goa",
  city: "Panaji",
  phone: "9000000000",
  pincode: "403001",
  delivery: "on",
  status: "approved",
  owner_id: "someone",
}))
  form.set(key, value);
assert.equal(parseApplication(form), null);
form.set("consent", "on");
const input = parseApplication(form);
assert.ok(input && !("status" in input) && !("owner_id" in input));
const email = "buyer@example.invalid",
  password = "test-only-password";
const { session } = await store.signUp(email, password);
assert.ok(session);
assert.equal((await store.signUp(email, password)).error, "credentials");
await store.apply(session, input);
await assert.rejects(store.apply(session, input));
const { session: other } = await store.signUp(
  "other@example.invalid",
  password,
);
assert.equal(await store.application(other), null);
await store.signOut(session);
assert.equal(await store.user(session), null);
await assert.rejects(store.apply(session, input));
const login = await store.signIn(email, password);
assert.deepEqual(await store.application(login.session), {
  ...input,
  status: "pending",
});
for (let i = 0; i < 5; i++)
  assert.equal(
    (await store.signIn(email, "incorrect-password")).error,
    "credentials",
  );
assert.equal((await store.signIn(email, password)).error, "rate");
console.log("SQLite account and validation checks passed");

// Use real PostgreSQL policies with stand-ins for Supabase's auth schema and JWT context.
const db = new PGlite();
const first = "00000000-0000-4000-8000-000000000001",
  second = "00000000-0000-4000-8000-000000000002";
const insert =
  "insert into vendor_applications(stall_name,market,city,state,pincode,phone,pickup,delivery,consent) values ('Test stall','Market','Panaji','Goa','403001','9000000000',true,false,true)";
const read = "select status from vendor_applications";
const denied = (sql) => assert.rejects(db.exec(sql), { code: "42501" });
try {
  await db.exec(`create role anon;create role authenticated;create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth to authenticated;
insert into auth.users values ('${first}'),('${second}');`);
  await db.exec(
    readFileSync(
      new URL(
        "../supabase/migrations/20261225093256_vendor_applications.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  await db.exec(
    readFileSync(
      new URL(
        "../supabase/migrations/20261225093300_vendor_review.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  const queue = "select owner_id, status from public.review_applications()";
  const approve = `select public.decide_application('${first}', 'approved') as ok`;
  const canReview = async () =>
    (await db.query("select public.is_reviewer() as ok")).rows[0].ok;
  const decide = async (owner, status) =>
    (
      await db.query("select public.decide_application($1,$2) as ok", [
        owner,
        status,
      ])
    ).rows[0].ok;
  await db.exec("set role anon");
  await denied("select public.is_reviewer()");
  await denied(queue);
  await denied(approve);
  await denied(read);
  await denied(insert);
  await db.exec(
    `set role authenticated; set request.jwt.claim.sub='${first}'; set request.jwt.claims='{"is_anonymous":true}'`,
  );
  await denied(insert);
  await db.exec("set request.jwt.claims='{}'");
  await denied(
    insert
      .replace("consent)", "consent,status)")
      .replace("false,true)", "false,true,'approved')"),
  );
  await denied(
    insert
      .replace("consent)", "consent,owner_id)")
      .replace("false,true)", `false,true,'${second}')`),
  );
  for (const invalid of ["false,false,true", "true,false,false"])
    await assert.rejects(db.exec(insert.replace("true,false,true", invalid)), {
      code: "23514",
    });
  await db.exec(insert);
  await assert.rejects(db.exec(insert), { code: "23505" });
  assert.deepEqual((await db.query(read)).rows, [{ status: "pending" }]);
  await denied("update vendor_applications set status='approved'");
  await denied("delete from vendor_applications");
  await db.exec(`set request.jwt.claim.sub='${second}'`);
  assert.deepEqual((await db.query(read)).rows, []);
  assert.equal(await canReview(), false);
  await denied(queue);
  await denied(approve);
  await denied(`insert into private.reviewers values ('${second}')`);
  await db.exec(insert);
  await db.exec(
    `reset role; insert into private.reviewers values ('${second}'); set role authenticated;set request.jwt.claims='{"is_anonymous":true}'`,
  );
  assert.equal(await canReview(), false);
  await denied(queue);
  await denied(approve);
  await db.exec("set request.jwt.claims='{}'");
  assert.equal(await canReview(), true);
  await denied("select * from private.vendor_review_log");
  await denied("update vendor_applications set status='approved'");
  assert.deepEqual((await db.query(read)).rows, [{ status: "pending" }]);
  assert.deepEqual((await db.query(queue)).rows, [
    { owner_id: first, status: "pending" },
  ]);
  assert.equal(await decide(second, "approved"), false);
  assert.equal(await decide(first, "pending"), false);
  assert.equal(await decide(first, null), false);
  assert.equal(await decide(first, "approved"), true);
  assert.equal(await decide(first, "rejected"), false);
  await db.exec(
    `reset role; delete from private.reviewers; set role authenticated`,
  );
  assert.equal(await canReview(), false);
  await denied(queue);
  await denied(approve);
  await db.exec(
    `reset role;insert into private.reviewers values ('${first}');set role authenticated;set request.jwt.claim.sub='${first}'`,
  );
  assert.equal(await decide(second, "rejected"), true);
  assert.deepEqual((await db.query(read)).rows, [{ status: "approved" }]);
  await db.exec("reset role");
  assert.deepEqual(
    (
      await db.query(
        "select owner_id,reviewer_id,decision from private.vendor_review_log where reviewed_at is not null order by owner_id",
      )
    ).rows,
    [
      { owner_id: first, reviewer_id: second, decision: "approved" },
      { owner_id: second, reviewer_id: first, decision: "rejected" },
    ],
  );
  console.log(
    "PostgreSQL migrations, row policies and audited reviewer decisions passed",
  );
} finally {
  await db.close();
}
