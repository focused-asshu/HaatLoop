import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { ensureInventory } from "./local-inventory";
import type { OrderEvent, Dispute, Metrics } from "./operations-model";

const initialized = new WeakSet<DatabaseSync>();
const now = "strftime('%Y-%m-%dT%H:%M:%fZ','now')";
const held =
  "SELECT 1 FROM orders o,json_each(o.items) i WHERE o.owner_id=OLD.owner AND o.status IN ('pending','accepted') AND json_extract(i.value,'$.id')=OLD.id";
const participant =
  "(o.buyer_id=? OR o.owner_id=(SELECT owner FROM applications WHERE owner=? AND status='approved'))";
const reviewer = "EXISTS(SELECT 1 FROM reviewers WHERE user_id=?)";

function ensureOperations(db: DatabaseSync) {
  if (initialized.has(db)) return;
  ensureInventory(db);
  db.exec("BEGIN IMMEDIATE");
  try {
    const old = db
      .prepare(
        "SELECT sql FROM sqlite_master WHERE name='orders' AND type='table'",
      )
      .get();
    // SQLite requires a table rebuild to extend the original status constraint.
    const upgrade = old && !String(old.sql).includes("'expired'");
    if (upgrade)
      db.exec(`
 DROP TRIGGER IF EXISTS protect_held_stock;
 DROP TRIGGER IF EXISTS preserve_stock_capacity;
 ALTER TABLE orders RENAME TO original_orders;`);
    db.exec(`
    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY, request_id TEXT NOT NULL,
      buyer_id TEXT NOT NULL REFERENCES users(id),
      owner_id TEXT NOT NULL REFERENCES applications(owner),
      stall_name TEXT NOT NULL, market TEXT NOT NULL, city TEXT NOT NULL,
      items TEXT NOT NULL CHECK(json_valid(items)), total_paise INTEGER NOT NULL CHECK(total_paise>0),
      method TEXT NOT NULL CHECK(method IN ('pickup','delivery')),
      slot TEXT NOT NULL, phone TEXT NOT NULL, address TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN
        ('pending','cancelled','accepted','rejected','ready','dispatched','completed','expired')),
      created_at TEXT NOT NULL, UNIQUE(buyer_id,request_id), CHECK(owner_id<>buyer_id)
    ) STRICT;`);
    if (upgrade)
      db.exec(
        "INSERT INTO orders SELECT * FROM original_orders; DROP TABLE original_orders;",
      );
    db.exec(`
 CREATE INDEX IF NOT EXISTS orders_by_stall ON orders(owner_id,created_at);
 CREATE INDEX IF NOT EXISTS orders_by_buyer ON orders(buyer_id,created_at);
 CREATE INDEX IF NOT EXISTS pending_orders ON orders(created_at) WHERE status='pending';
 CREATE TRIGGER IF NOT EXISTS protect_held_stock BEFORE DELETE ON vendor_inventory
 WHEN EXISTS(${held}) BEGIN SELECT RAISE(ABORT,'Reserved stock'); END;
 CREATE TRIGGER IF NOT EXISTS protect_held_identity BEFORE UPDATE OF name,unit ON vendor_inventory
 WHEN (NEW.name<>OLD.name OR NEW.unit<>OLD.unit) AND EXISTS(${held})
 BEGIN SELECT RAISE(ABORT,'Reserved stock'); END;
 CREATE TRIGGER IF NOT EXISTS preserve_stock_capacity BEFORE UPDATE OF quantity ON vendor_inventory
 WHEN NEW.quantity + (SELECT total(json_extract(i.value,'$.quantity')) FROM orders o,json_each(o.items) i
 WHERE o.owner_id=OLD.owner AND o.status IN ('pending','accepted') AND json_extract(i.value,'$.id')=OLD.id)>9999
 BEGIN SELECT RAISE(ABORT,'Reserved stock'); END;
 CREATE TRIGGER IF NOT EXISTS return_reservations AFTER UPDATE OF status ON orders
 WHEN OLD.status IN ('pending','accepted') AND NEW.status IN ('cancelled','rejected','expired')
 BEGIN
 UPDATE vendor_inventory SET quantity=quantity+(SELECT json_extract(value,'$.quantity') FROM json_each(OLD.items)
 WHERE json_extract(value,'$.id')=vendor_inventory.id),version=version+1,updated_at=CURRENT_TIMESTAMP
 WHERE owner=OLD.owner_id AND id IN (SELECT json_extract(value,'$.id') FROM json_each(OLD.items));
 SELECT CASE WHEN changes()<>json_array_length(OLD.items) THEN RAISE(ABORT,'Stock unavailable') END;
 END;
 CREATE TABLE IF NOT EXISTS disputes(
 id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id), opened_by TEXT NOT NULL REFERENCES users(id),
 reason TEXT NOT NULL CHECK(length(trim(reason)) BETWEEN 10 AND 500),
 status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','resolved','dismissed')),
 resolution TEXT CHECK(length(trim(resolution)) BETWEEN 10 AND 500),
 created_at TEXT NOT NULL DEFAULT (${now}),reviewed_by TEXT REFERENCES users(id),reviewed_at TEXT,
 UNIQUE(order_id,opened_by)) STRICT;
 CREATE TABLE IF NOT EXISTS order_events(
 id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))), order_id TEXT NOT NULL REFERENCES orders(id),
 recipient_id TEXT NOT NULL REFERENCES users(id),message TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT (${now}), read_at TEXT) STRICT;
 CREATE INDEX IF NOT EXISTS event_inbox ON order_events(recipient_id,created_at);
 `);
    for (const [trigger, action, orderId, message] of [
      [
        "placed",
        "INSERT ON orders",
        "NEW.id",
        "'Order placed. Awaiting confirmation.'",
      ],
      [
        "transition",
        "UPDATE OF status ON orders",
        "NEW.id",
        `CASE NEW.status
 WHEN 'expired' THEN 'Reservation expired. Stock released.'
 WHEN 'rejected' THEN 'Order declined. Stock released.'
 WHEN 'cancelled' THEN 'Order cancelled. Stock released.'
 WHEN 'ready' THEN 'Ready for pickup.'
 WHEN 'dispatched' THEN 'Out for delivery.'
 ELSE 'Order '||NEW.status||'.' END`,
      ],
      [
        "opened",
        "INSERT ON disputes",
        "NEW.order_id",
        "'A dispute was opened.'",
      ],
      [
        "reviewed",
        "UPDATE OF status ON disputes",
        "NEW.order_id",
        "'Dispute '||NEW.status||'.'",
      ],
    ]) {
      db.exec(`CREATE TRIGGER IF NOT EXISTS notify_${trigger} AFTER ${action}
 BEGIN
 INSERT INTO order_events(order_id,recipient_id,message)
 SELECT id,buyer_id,${message} FROM orders WHERE id=${orderId}
 UNION ALL SELECT id,owner_id,${message} FROM orders WHERE id=${orderId};
 END;`);
    }
    db.exec("COMMIT");
    initialized.add(db);
  } catch (e) {
    if (db.isTransaction) db.exec("ROLLBACK");
    throw e;
  }
}

export function expireOrders(db: DatabaseSync) {
  ensureOperations(db);
  return Number(
    db
      .prepare(
        "UPDATE orders SET status='expired' WHERE status='pending' AND julianday(created_at)<=julianday('now','-30 minutes')",
      )
      .run().changes,
  );
}

export function localOperations(db: DatabaseSync, userId: string) {
  expireOrders(db);
  return {
    events(): OrderEvent[] {
      expireOrders(db);
      return db
        .prepare(
          "SELECT * FROM order_events WHERE recipient_id=? ORDER BY created_at DESC,rowid DESC",
        )
        .all(userId) as OrderEvent[];
    },
    read() {
      db.prepare(
        `UPDATE order_events SET read_at=${now} WHERE recipient_id=? AND read_at IS NULL`,
      ).run(userId);
    },
    disputes(admin: boolean): Dispute[] {
      const rows = db.prepare(
        `SELECT d.* FROM disputes d JOIN orders o ON o.id=d.order_id WHERE ${admin ? reviewer : participant} ORDER BY d.created_at DESC,d.rowid DESC`,
      );
      return (admin ? rows.all(userId) : rows.all(userId, userId)) as Dispute[];
    },
    open(id: string, reason: string) {
      if (
        db
          .prepare(
            `INSERT INTO disputes(id,order_id,opened_by,reason) SELECT ?,o.id,?,? FROM orders o WHERE o.id=? AND ${participant}`,
          )
          .run(randomUUID(), userId, reason.trim(), id, userId, userId)
          .changes !== 1
      )
        throw new Error("Dispute unavailable");
    },
    resolve(id: string, decision: string, note: string) {
      if (!["resolved", "dismissed"].includes(decision))
        throw new Error("Invalid decision");
      if (
        db
          .prepare(
            `UPDATE disputes SET status=?,resolution=?,reviewed_at=${now},reviewed_by=? WHERE id=? AND status='open' AND ${reviewer}
 AND EXISTS(SELECT 1 FROM orders WHERE orders.id=disputes.order_id AND ? NOT IN (buyer_id,owner_id))`,
          )
          .run(decision, note.trim(), userId, id, userId, userId).changes !== 1
      )
        throw new Error("Review unavailable");
    },
    metrics(): Metrics {
      expireOrders(db);
      const metrics = db
        .prepare(
          `SELECT count(*) FILTER(WHERE status='pending') pending,
 count(*) FILTER(WHERE status IN ('accepted','ready','dispatched')) active,
 count(*) FILTER(WHERE status='completed') completed,count(*) FILTER(WHERE status='expired') expired,
 (SELECT count(*) FROM disputes WHERE status='open') open_disputes FROM orders HAVING ${reviewer}`,
        )
        .get(userId);
      if (!metrics) throw new Error("Reviewer required");
      return metrics as Metrics;
    },
  };
}
