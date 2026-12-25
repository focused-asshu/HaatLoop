import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { ensureInventory } from "./local-inventory";
import type { Order, OrderInput } from "./order-model";

function atomic<T>(db: DatabaseSync, run: () => T) {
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

export function localOrders(db: DatabaseSync, userId: string) {
  ensureInventory(db);
  // Preserve snapshots after fulfilment. Pending reservations need their original
  // inventory rows and enough room to return every held unit on cancellation.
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
        ('pending','cancelled','accepted','rejected','ready','dispatched','completed')),
      created_at TEXT NOT NULL, UNIQUE(buyer_id,request_id), CHECK(owner_id<>buyer_id)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS orders_by_stall ON orders(owner_id,created_at);
    CREATE INDEX IF NOT EXISTS orders_by_buyer ON orders(buyer_id,created_at);
    CREATE TRIGGER IF NOT EXISTS protect_held_stock BEFORE DELETE ON vendor_inventory
    WHEN EXISTS(SELECT 1 FROM orders o,json_each(o.items) i WHERE o.owner_id=OLD.owner
      AND o.status='pending' AND json_extract(i.value,'$.id')=OLD.id)
    BEGIN SELECT RAISE(ABORT,'Pending stock'); END;
    CREATE TRIGGER IF NOT EXISTS preserve_stock_capacity BEFORE UPDATE OF quantity ON vendor_inventory
    WHEN NEW.quantity + (SELECT total(json_extract(i.value,'$.quantity')) FROM orders o,json_each(o.items) i
      WHERE o.owner_id=OLD.owner AND o.status='pending' AND json_extract(i.value,'$.id')=OLD.id)>9999
    BEGIN SELECT RAISE(ABORT,'Pending stock'); END;
  `);
  return {
    place(input: OrderInput): string {
      return atomic(db, () => {
        const previous = db
          .prepare("SELECT id FROM orders WHERE buyer_id=? AND request_id=?")
          .get(userId, input.request_id);
        if (previous) return String(previous.id);
        const read =
          db.prepare(`SELECT i.owner,i.name,i.unit,a.stallName,a.market,a.city
          FROM vendor_inventory i JOIN applications a ON a.owner=i.owner
          JOIN vendor_profiles p ON p.owner_id=i.owner
          WHERE i.id=? AND i.owner<>? AND a.status='approved' AND i.published AND i.active
          AND i.pricePaise=? AND i.quantity>=? AND p.is_open
          AND ((?='pickup' AND p.pickup) OR (?='delivery' AND p.delivery))`);
        const hold = db.prepare(
          "UPDATE vendor_inventory SET quantity=quantity-?,version=version+1,updated_at=CURRENT_TIMESTAMP WHERE id=?",
        );
        const seen = new Set<string>();
        const items: Order["items"] = [];
        let stall: ReturnType<typeof read.get>;
        let total = 0;
        for (const { id, quantity, price_paise } of input.items) {
          if (
            seen.has(id) ||
            !Number.isSafeInteger(quantity) ||
            quantity < 1 ||
            !Number.isSafeInteger(price_paise)
          )
            throw new Error("Invalid cart");
          seen.add(id);
          const row = read.get(
            id,
            userId,
            price_paise,
            quantity,
            input.method,
            input.method,
          );
          if (!row || (stall && row.owner !== stall.owner))
            throw new Error("Stock unavailable");
          stall = row;
          items.push({
            id,
            quantity,
            price_paise,
            name: String(row.name),
            unit: row.unit as Order["items"][number]["unit"],
          });
          total += quantity * price_paise;
          hold.run(quantity, id);
        }
        if (!stall || !Number.isSafeInteger(total))
          throw new Error("Invalid cart");
        const id = randomUUID();
        db.prepare(
          `INSERT INTO orders(id,request_id,buyer_id,owner_id,stall_name,market,city,items,total_paise,method,slot,phone,address,created_at)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        ).run(
          id,
          input.request_id,
          userId,
          String(stall.owner),
          String(stall.stallName),
          String(stall.market),
          String(stall.city),
          JSON.stringify(items),
          total,
          input.method,
          input.slot,
          input.phone,
          input.method === "delivery" ? input.address : "",
          new Date().toISOString(),
        );
        return id;
      });
    },
    change(id: string, next: string): void {
      atomic(db, () => {
        const updated = db
          .prepare(
            `UPDATE orders SET status=? WHERE id=? AND (
          (buyer_id=? AND status='pending' AND ?='cancelled') OR
          (owner_id=(SELECT owner FROM applications WHERE owner=? AND status='approved') AND (
            (status='pending' AND ? IN ('accepted','rejected')) OR
            (status='accepted' AND ?=CASE method WHEN 'pickup' THEN 'ready' ELSE 'dispatched' END) OR
            (status IN ('ready','dispatched') AND ?='completed')
          ))
        ) RETURNING items,owner_id`,
          )
          .get(next, id, userId, next, userId, next, next, next);
        if (!updated) throw new Error("Order change unavailable");
        if (next === "rejected" || next === "cancelled") {
          const restore = db.prepare(
            "UPDATE vendor_inventory SET quantity=quantity+?,version=version+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND owner=?",
          );
          for (const item of JSON.parse(
            String(updated.items),
          ) as Order["items"]) {
            if (
              restore.run(item.quantity, item.id, String(updated.owner_id))
                .changes !== 1
            )
              throw new Error("Stock unavailable");
          }
        }
      });
    },
    list(vendor: boolean): Order[] {
      const filter = vendor
        ? "owner_id=(SELECT owner FROM applications WHERE owner=? AND status='approved')"
        : "buyer_id=?";
      return db
        .prepare(
          "SELECT * FROM orders WHERE " +
            filter +
            " ORDER BY created_at DESC,id DESC",
        )
        .all(userId)
        .map(
          (row) => ({ ...row, items: JSON.parse(String(row.items)) }) as Order,
        );
    },
  };
}
