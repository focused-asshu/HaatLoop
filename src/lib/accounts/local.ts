import {
  createHash,
  randomBytes,
  randomUUID,
  scrypt,
  timingSafeEqual,
} from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { AccountStore, Application, AuthResult } from "./types";

const sessionLifetime = 7 * 24 * 60 * 60 * 1000;
const attemptWindow = 15 * 60 * 1000;
const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
const databases = new Map<string, DatabaseSync>();

function transaction<T>(db: DatabaseSync, run: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = run();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    if (db.isTransaction) db.exec("ROLLBACK");
    throw error;
  }
}

export function database() {
  const path = process.env.HAATLOOP_DB_PATH || ".haatloop/local.sqlite";
  const existing = databases.get(path);
  if (existing) return existing;
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(path);
  try {
    db.exec("PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON");
    transaction(db, () => {
      const version = db.prepare("PRAGMA user_version").get()?.user_version;
      db.exec(`CREATE TABLE IF NOT EXISTS reviewers(user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE) STRICT;
      CREATE TABLE IF NOT EXISTS vendor_review_log(owner TEXT PRIMARY KEY REFERENCES applications(owner) ON DELETE CASCADE,reviewer TEXT NOT NULL, decision TEXT NOT NULL, reviewed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP) STRICT;`);
      if (version === 1) return;
      if (version !== 0)
        throw new Error("Unsupported local account database version.");
      db.exec(`
        CREATE TABLE users (
          id TEXT PRIMARY KEY,
          email TEXT UNIQUE NOT NULL,
          salt TEXT NOT NULL,
          password_hash BLOB NOT NULL
        ) STRICT;
        CREATE TABLE sessions (
          token_hash TEXT PRIMARY KEY,
          owner TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          expires INTEGER NOT NULL
        ) STRICT;
        CREATE TABLE attempts (
          bucket TEXT PRIMARY KEY,
          count INTEGER NOT NULL,
          expires INTEGER NOT NULL
        ) STRICT;
        CREATE TABLE applications (
          owner TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
          stallName TEXT NOT NULL CHECK(length(trim(stallName)) BETWEEN 2 AND 80),
          market TEXT NOT NULL CHECK(length(trim(market)) BETWEEN 2 AND 80),
          city TEXT NOT NULL CHECK(length(trim(city)) BETWEEN 2 AND 80),
          state TEXT NOT NULL CHECK(length(trim(state)) BETWEEN 2 AND 80),
          pincode TEXT NOT NULL CHECK(pincode GLOB '[1-9][0-9][0-9][0-9][0-9][0-9]'),
          phone TEXT NOT NULL CHECK(phone GLOB '[6-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]'),
          pickup INTEGER NOT NULL CHECK(pickup IN (0,1)),
          delivery INTEGER NOT NULL CHECK(delivery IN (0,1)),
          status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
          submitted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
          CHECK(pickup OR delivery)
        ) STRICT;
        PRAGMA user_version = 1;
      `);
    });
    databases.set(path, db);
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(
      password,
      salt,
      32,
      { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
      (error, key) => {
        if (error) reject(error);
        else resolve(key);
      },
    );
  });
}

const activeOwner =
  "SELECT owner FROM sessions WHERE token_hash = ? AND expires > ?";

export function localStore(): AccountStore {
  const db = database();
  async function authenticate(
    mode: "signup" | "signin",
    rawEmail: string,
    password: string,
  ): Promise<AuthResult> {
    const email = rawEmail.trim().toLowerCase();
    const bucket = digest(mode + ":" + email);
    const now = Date.now();
    db.prepare("DELETE FROM attempts WHERE expires <= ?").run(now);
    // Claim a slot before the asynchronous password check, including for unknown users.
    const attempt = db
      .prepare(
        `
      INSERT INTO attempts VALUES (?,1,?)
      ON CONFLICT(bucket) DO UPDATE SET count = count + 1 WHERE count < 5
    `,
      )
      .run(bucket, now + attemptWindow);
    if (!attempt.changes) return { error: "rate" };
    const user =
      mode === "signin"
        ? db
            .prepare("SELECT id,salt,password_hash FROM users WHERE email = ?")
            .get(email)
        : undefined;
    const salt = user ? String(user.salt) : randomBytes(16).toString("hex");
    const hash = await derive(password, salt);
    if (
      mode === "signin" &&
      (!user || !timingSafeEqual(hash, user.password_hash as Uint8Array))
    )
      return { error: "credentials" };
    const id = user ? String(user.id) : randomUUID();
    return transaction<AuthResult>(db, () => {
      if (mode === "signup") {
        const insert = db
          .prepare(
            "INSERT INTO users VALUES (?,?,?,?) ON CONFLICT(email) DO NOTHING",
          )
          .run(id, email, salt, hash);
        if (!insert.changes) return { error: "credentials" };
      }
      db.prepare("DELETE FROM attempts WHERE bucket=?").run(bucket);
      db.prepare("DELETE FROM sessions WHERE expires <= ?").run(Date.now());
      const accessToken = randomBytes(32).toString("base64url");
      db.prepare("INSERT INTO sessions VALUES (?,?,?)").run(
        digest(accessToken),
        id,
        Date.now() + sessionLifetime,
      );
      return { session: { accessToken, refreshToken: "" } };
    });
  }
  return {
    async isReviewer({ accessToken }) {
      return !!db
        .prepare(`SELECT 1 FROM reviewers WHERE user_id=(${activeOwner})`)
        .get(digest(accessToken), Date.now());
    },
    async reviews({ accessToken }) {
      const rows = db
        .prepare(
          `SELECT a.* FROM applications a JOIN reviewers r ON r.user_id=(${activeOwner}) WHERE a.owner<>r.user_id ORDER BY submitted_at,owner`,
        )
        .all(digest(accessToken), Date.now());
      return rows.map((r) => ({
        owner: String(r.owner),
        submittedAt: String(r.submitted_at).replace(" ", "T") + "Z",
        stallName: String(r.stallName),
        market: String(r.market),
        city: String(r.city),
        state: String(r.state),
        pincode: String(r.pincode),
        phone: String(r.phone),
        pickup: !!r.pickup,
        delivery: !!r.delivery,
        status: r.status as Application["status"],
      }));
    },
    async decide({ accessToken }, owner, decision) {
      return transaction(db, () => {
        const reviewer = db
          .prepare(
            `SELECT user_id FROM reviewers WHERE user_id=(${activeOwner})`,
          )
          .get(digest(accessToken), Date.now())?.user_id;
        if (!reviewer || reviewer === owner) return false;
        if (
          !db
            .prepare(
              "UPDATE applications SET status=? WHERE owner=? AND status='pending'",
            )
            .run(decision, owner).changes
        )
          return false;
        db.prepare(
          "INSERT INTO vendor_review_log(owner,reviewer,decision) VALUES(?,?,?)",
        ).run(owner, reviewer, decision);
        return true;
      });
    },
    signUp: (email, password) => authenticate("signup", email, password),
    signIn: (email, password) => authenticate("signin", email, password),
    async user({ accessToken }) {
      const row = db
        .prepare(`SELECT id,email FROM users WHERE id = (${activeOwner})`)
        .get(digest(accessToken), Date.now());
      return row ? { id: String(row.id), email: String(row.email) } : null;
    },
    async refresh() {
      return null;
    },
    async signOut({ accessToken }) {
      db.prepare("DELETE FROM sessions WHERE token_hash=?").run(
        digest(accessToken),
      );
    },
    async application({ accessToken }) {
      const row = db
        .prepare(
          `SELECT stallName,market,city,state,pincode,phone,pickup,delivery,status FROM applications WHERE owner = (${activeOwner})`,
        )
        .get(digest(accessToken), Date.now());
      if (!row) return null;
      return {
        stallName: String(row.stallName),
        market: String(row.market),
        city: String(row.city),
        state: String(row.state),
        pincode: String(row.pincode),
        phone: String(row.phone),
        pickup: !!row.pickup,
        delivery: !!row.delivery,
        status: row.status as Application["status"],
      };
    },
    async apply({ accessToken }, input) {
      const result = db
        .prepare(
          `
        INSERT INTO applications (stallName,market,city,state,pincode,phone,pickup,delivery,owner)
        SELECT ?,?,?,?,?,?,?,?,owner FROM sessions WHERE token_hash = ? AND expires > ?
      `,
        )
        .run(
          input.stallName.trim(),
          input.market.trim(),
          input.city.trim(),
          input.state.trim(),
          input.pincode,
          input.phone,
          Number(input.pickup),
          Number(input.delivery),
          digest(accessToken),
          Date.now(),
        );
      if (!result.changes) throw new Error("Sign in before applying.");
    },
  };
}
