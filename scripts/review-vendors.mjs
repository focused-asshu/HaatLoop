import { existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { mode } from "../src/lib/accounts/session.ts";

function review([command = "list", owner, ...extra]) {
  if (mode() !== "local")
    throw new Error(
      "Vendor review requires HAATLOOP_AUTH=local outside Vercel.",
    );

  const listing = command === "list";
  const managing = command === "grant" || command === "revoke";
  if (
    extra.length ||
    (listing
      ? owner !== undefined
      : managing
        ? !owner
        : !["approve", "reject"].includes(command) ||
          !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(owner ?? ""))
  )
    throw new Error(
      "Usage: node scripts/review-vendors.mjs list | approve <owner-id> | reject <owner-id>",
    );

  const path = process.env.HAATLOOP_DB_PATH || ".haatloop/local.sqlite";
  if (!existsSync(path))
    throw new Error("No local account database. Create a test account first.");

  const db = new DatabaseSync(path, { readOnly: listing, timeout: 5000 });
  try {
    if (db.prepare("PRAGMA user_version").get().user_version !== 1)
      throw new Error("Unsupported local account database version.");
    if (managing) {
      const id = db
        .prepare("SELECT id FROM users WHERE email=?")
        .get(owner.trim().toLowerCase())?.id;
      if (!id) throw new Error("Sign up with a local account first.");
      db.prepare(
        command === "grant"
          ? "INSERT OR IGNORE INTO reviewers(user_id) VALUES(?)"
          : "DELETE FROM reviewers WHERE user_id=?",
      ).run(id);
      console.log("Reviewer access updated.");
      return;
    }
    if (listing) {
      const rows = db
        .prepare(
          `SELECT owner, stallName, market, city, state, pickup, delivery, submitted_at
         FROM applications WHERE status = 'pending' ORDER BY submitted_at, owner`,
        )
        .all();
      console.log(JSON.stringify(rows, null, 2));
      return;
    }
    const status = command === "approve" ? "approved" : "rejected";
    const { changes } = db
      .prepare(
        "UPDATE applications SET status = ? WHERE owner = ? AND status = 'pending'",
      )
      .run(status, owner);
    if (!changes) throw new Error("No pending application for this owner.");
    console.log(`Local application ${owner} is now ${status}.`);
  } finally {
    db.close();
  }
}

try {
  review(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
