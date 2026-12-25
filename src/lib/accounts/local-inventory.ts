import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type { InventoryInput, InventoryItem } from "./inventory-model";

// Check approval in the same statement as each operation, even for a previously
// approved session. The caller provides the authenticated account ID.
const approvedOwner =
  "(SELECT owner FROM applications WHERE owner=? AND status='approved')";

export function localInventory(db: DatabaseSync, owner: string) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS vendor_inventory (
      id TEXT PRIMARY KEY,
      owner TEXT NOT NULL REFERENCES applications(owner) ON DELETE CASCADE,
      name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 2 AND 60),
      unit TEXT NOT NULL CHECK(unit IN ('kg','piece','bunch')),
      quantity INTEGER NOT NULL CHECK(quantity BETWEEN 0 AND 9999),
      pricePaise INTEGER NOT NULL CHECK(pricePaise BETWEEN 1 AND 9999999),
      active INTEGER NOT NULL CHECK(active IN (0,1)),
      version INTEGER NOT NULL DEFAULT 1 CHECK(version > 0),
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) STRICT;
    CREATE INDEX IF NOT EXISTS inventory_by_owner ON vendor_inventory(owner,updated_at,id);
  `);

  return {
    list(): InventoryItem[] {
      return db
        .prepare(
          `SELECT id,name,unit,quantity,pricePaise,active,version
        FROM vendor_inventory WHERE owner=${approvedOwner}
        ORDER BY updated_at DESC,id DESC`,
        )
        .all(owner)
        .map((row) => ({
          id: String(row.id),
          name: String(row.name),
          unit: row.unit as InventoryItem["unit"],
          quantity: Number(row.quantity),
          pricePaise: Number(row.pricePaise),
          active: !!row.active,
          version: Number(row.version),
        }));
    },
    save(input: InventoryInput, id?: string, version?: number) {
      const fields = [
        input.name,
        input.unit,
        input.quantity,
        input.pricePaise,
        Number(input.active),
      ];
      if (id === undefined && version === undefined) {
        return (
          db
            .prepare(
              `INSERT INTO vendor_inventory(id,name,unit,quantity,pricePaise,active,owner)
          SELECT ?,?,?,?,?,?,owner FROM applications WHERE owner=? AND status='approved'`,
            )
            .run(randomUUID(), ...fields, owner).changes === 1
        );
      }
      if (!id || !version) return false;
      return (
        db
          .prepare(
            `UPDATE vendor_inventory
        SET name=?,unit=?,quantity=?,pricePaise=?,active=?,version=version+1,updated_at=CURRENT_TIMESTAMP
        WHERE owner=${approvedOwner} AND id=? AND version=?`,
          )
          .run(...fields, owner, id, version).changes === 1
      );
    },
    remove(id: string, version: number) {
      return (
        db
          .prepare(
            `DELETE FROM vendor_inventory WHERE owner=${approvedOwner} AND id=? AND version=?`,
          )
          .run(owner, id, version).changes === 1
      );
    },
  };
}
