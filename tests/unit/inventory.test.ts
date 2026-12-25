// @vitest-environment node
import { DatabaseSync } from "node:sqlite";
import { expect, test } from "vitest";
import { parseItem } from "@/lib/accounts/inventory-model";
import { localInventory } from "@/lib/accounts/local-inventory";

function form(fields: Record<string, string> = {}) {
  const result = new FormData();
  for (const [key, value] of Object.entries({
    name: "  Tomatoes ",
    unit: "kg",
    quantity: "3",
    price: "35.50",
    ...fields,
  }))
    result.set(key, value);
  return result;
}

test("accepts precise paise and whole stock, ignoring client-supplied ownership", () => {
  expect(
    parseItem(form({ owner: "someone", version: "22", active: "on" })),
  ).toEqual({
    name: "Tomatoes",
    unit: "kg",
    quantity: 3,
    pricePaise: 3550,
    active: true,
  });
  expect(parseItem(form({ price: ".01", quantity: "0" }))).toMatchObject({
    pricePaise: 1,
    active: false,
    quantity: 0,
  });
  expect(
    parseItem(form({ price: "99999.99", quantity: "9999" }))?.pricePaise,
  ).toBe(9999999);
});

test("rejects ambiguous and invalid inventory input", () => {
  const duplicate = form();
  duplicate.append("price", "20");
  expect(parseItem(duplicate)).toBeNull();
  for (const [key, values] of Object.entries({
    price: ["0", "0.00", "100000.00", "2.002", "NaN", "1e2", "-1"],
    quantity: ["", "-1", "1.2", "10000"],
    unit: ["box"],
    name: [" ", "x", "A\nB", "x".repeat(61)],
    active: ["yes"],
  }))
    for (const value of values)
      expect(parseItem(form({ [key]: value }))).toBeNull();
});

test("only approved owners can manage inventory and stale writes fail", () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(`CREATE TABLE applications(owner TEXT PRIMARY KEY,status TEXT);
      INSERT INTO applications VALUES ('alice','pending'),('bob','approved');`);
    const alice = localInventory(db, "alice");
    const bob = localInventory(db, "bob");
    const input = parseItem(form())!;
    expect(alice.save(input)).toBe(false);
    db.exec("UPDATE applications SET status='approved' WHERE owner='alice'");
    expect(alice.save(input)).toBe(true);
    const { id, version } = alice.list()[0]!;
    expect(bob.list()).toEqual([]);
    expect(bob.save(input, id, version)).toBe(false);
    expect(bob.remove(id, version)).toBe(false);
    expect(alice.save({ ...input, quantity: 0 }, id, version)).toBe(true);
    expect(alice.save(input, id, version)).toBe(false);
    expect(alice.remove(id, version)).toBe(false);
    expect(alice.list()).toEqual([
      { ...input, id, quantity: 0, version: version + 1 },
    ]);
    db.exec("UPDATE applications SET status='rejected' WHERE owner='alice'");
    expect(alice.list()).toEqual([]);
    expect(alice.save(input, id, version + 1)).toBe(false);
    expect(alice.remove(id, version + 1)).toBe(false);
    db.exec("UPDATE applications SET status='approved' WHERE owner='alice'");
    expect(alice.remove(id, version + 1)).toBe(true);
    expect(alice.list()).toEqual([]);
  } finally {
    db.close();
  }
});
