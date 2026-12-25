// @vitest-environment node
import { DatabaseSync } from "node:sqlite";
import { expect, test } from "vitest";
import { parseItem } from "@/lib/accounts/inventory-model";
import { localInventory } from "@/lib/accounts/local-inventory";
import { productPhoto } from "@/lib/accounts/photo";
import sharp from "sharp";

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
    published: false,
    category: "other",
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
    published: ["yes"],
    category: ["", "unknown", "constructor"],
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
      { ...input, id, quantity: 0, version: version + 1, photo: null },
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

test("normalizes photos, strips metadata, preserves and clears uploads", async () => {
  const f = form({ published: "on", category: "fruit" });
  const bytes = await sharp({
    create: { width: 600, height: 300, channels: 3, background: "red" },
  })
    .withMetadata()
    .png()
    .toBuffer();
  f.set(
    "photo",
    new File([new Uint8Array(bytes)], "fruit.png", { type: "image/png" }),
  );
  const photo = await productPhoto(f);
  expect(photo).toMatch(/^data:image\/jpeg;base64,/);
  const meta = await sharp(
    Buffer.from(photo!.split(",")[1]!, "base64"),
  ).metadata();
  expect(meta).toMatchObject({ width: 360, height: 180, format: "jpeg" });
  expect(meta.exif).toBeUndefined();
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(
      "CREATE TABLE applications(owner TEXT PRIMARY KEY,status TEXT); INSERT INTO applications VALUES ('alice','approved');",
    );
    const stock = localInventory(db, "alice");
    const input = parseItem(f)!;
    expect(stock.save({ ...input, photo })).toBe(true);
    const { id } = stock.list()[0]!;
    expect(stock.save(input, id, 1)).toBe(true);
    expect(stock.list()[0]).toMatchObject({
      published: true,
      category: "fruit",
      photo,
    });
    expect(stock.save({ ...input, photo: null }, id, 2)).toBe(true);
    expect(stock.list()[0]?.photo).toBeNull();
  } finally {
    db.close();
  }
});

test("rejects spoofed or oversized photos", async () => {
  for (const data of ["<svg />", "a".repeat(900001)]) {
    const f = form();
    f.set("photo", new File([data], "photo.jpg", { type: "image/jpeg" }));
    await expect(productPhoto(f)).rejects.toThrow();
  }
});
