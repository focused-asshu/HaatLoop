// @vitest-environment node
import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { localOrders } from "@/lib/accounts/local-orders";
import { localOperations, expireOrders } from "@/lib/accounts/local-operations";
import type { OrderInput } from "@/lib/accounts/order-model";

function setup() {
  const db = new DatabaseSync(":memory:");
  db.exec(`CREATE TABLE users(id TEXT PRIMARY KEY);
 INSERT INTO users VALUES ('buyer'),('stall'),('other');
 CREATE TABLE reviewers(user_id TEXT PRIMARY KEY);
 INSERT INTO reviewers VALUES('other'),('buyer');
 CREATE TABLE applications(owner TEXT PRIMARY KEY,status TEXT,stallName TEXT,market TEXT,city TEXT);
 INSERT INTO applications VALUES ('stall','approved','Greens','Centre','Pune'),('other','approved','Fresh','Hill','Pune');
 CREATE TABLE vendor_profiles(owner_id TEXT PRIMARY KEY,is_open INTEGER,pickup INTEGER,delivery INTEGER);
 INSERT INTO vendor_profiles VALUES ('stall',1,1,1),('other',1,1,0);`);
  const buyer = localOrders(db, "buyer"),
    vendor = localOrders(db, "stall"),
    other = localOrders(db, "other");
  db.exec(`INSERT INTO vendor_inventory(id,owner,name,unit,quantity,pricePaise,active,published) VALUES
 ('a','stall','Apple','kg',3,3500,1,1),('b','other','Mint','bunch',2,1000,1,1)`);
  const input: OrderInput = {
    items: [{ id: "a", price_paise: 3500, quantity: 2 }],
    slot: new Date(Date.now() + 7200000).toISOString(),
    method: "pickup",
    address: "",
    phone: "9000000000",
    request_id: randomUUID(),
  };
  const stock = () =>
    db
      .prepare("SELECT quantity,version FROM vendor_inventory WHERE id='a'")
      .get();
  return { db, buyer, vendor, other, input, stock };
}

test("holds once, isolates orders and restores pending stock exactly once", ({
  onTestFinished,
}) => {
  const { db, buyer, vendor, other, input, stock } = setup();
  onTestFinished(() => db.close());
  const id = buyer.place(input);
  expect(buyer.place(input)).toBe(id);
  expect(stock()).toEqual({ quantity: 1, version: 2 });
  expect(other.list(true)).toEqual([]);
  expect(other.list(false)).toEqual([]);
  expect(vendor.list(true)).toEqual(buyer.list(false));
  expect(vendor.list(true)[0]).toMatchObject({
    total_paise: 7000,
    status: "pending",
  });
  expect(() => other.change(id, "accepted")).toThrow();
  expect(() => buyer.change(id, "accepted")).toThrow();
  expect(() => vendor.change(id, "cancelled")).toThrow();
  expect(() => db.exec("DELETE FROM vendor_inventory WHERE id='a'")).toThrow();
  expect(() =>
    db.exec("UPDATE vendor_inventory SET quantity=9999 WHERE id='a'"),
  ).toThrow();
  buyer.change(id, "cancelled");
  expect(() => vendor.change(id, "rejected")).toThrow();
  expect(stock()).toEqual({ quantity: 3, version: 3 });
  vendor.change(
    buyer.place({ ...input, request_id: randomUUID() }),
    "rejected",
  );
  expect(stock()).toEqual({ quantity: 3, version: 5 });
});

test("rolls back mixed stalls and refuses stale, own, hidden and unavailable stock", ({
  onTestFinished,
}) => {
  const { db, buyer, vendor, input, stock } = setup();
  onTestFinished(() => db.close());
  expect(() =>
    buyer.place({
      ...input,
      items: [...input.items, { id: "b", quantity: 1, price_paise: 1000 }],
    }),
  ).toThrow();
  expect(() => vendor.place(input)).toThrow();
  for (const sql of [
    "UPDATE vendor_inventory SET quantity=1",
    "UPDATE vendor_inventory SET pricePaise=100",
    "UPDATE vendor_inventory SET published=0",
    "UPDATE vendor_profiles SET pickup=0",
    "UPDATE vendor_profiles SET is_open=0",
    "UPDATE applications SET status='rejected'",
  ]) {
    db.exec("SAVEPOINT invalid;" + sql + ";RELEASE invalid");
    expect(() => buyer.place(input)).toThrow();
    db.exec(
      "UPDATE vendor_inventory SET quantity=3,pricePaise=3500,published=1 WHERE id='a';UPDATE vendor_profiles SET pickup=1,is_open=1;UPDATE applications SET status='approved'",
    );
  }
  expect(stock()).toEqual({ quantity: 3, version: 1 });
  expect(buyer.list(false)).toEqual([]);
});

test.each(["pickup", "delivery"] as const)(
  "requires correct %s transitions and retains sold snapshots",
  (method) => {
    const { db, buyer, vendor, input } = setup();
    try {
      const id = buyer.place({
        ...input,
        method,
        address: "Test address, Pune",
      });
      expect(() => vendor.change(id, "completed")).toThrow();
      vendor.change(id, "accepted");
      expect(() =>
        vendor.change(id, method === "pickup" ? "dispatched" : "ready"),
      ).toThrow();
      vendor.change(id, method === "pickup" ? "ready" : "dispatched");
      expect(() => buyer.change(id, "cancelled")).toThrow();
      vendor.change(id, "completed");
      db.exec("DELETE FROM vendor_inventory");
      expect(buyer.list(false)[0]).toMatchObject({
        status: "completed",
        items: [{ name: "Apple", quantity: 2 }],
      });
    } finally {
      db.close();
    }
  },
);

test("expiration releases held units once and notifies both participants", ({
  onTestFinished,
}) => {
  const { db, buyer, vendor, input, stock } = setup();
  onTestFinished(() => db.close());
  const id = buyer.place(input);
  expect(expireOrders(db)).toBe(0);
  db.exec("UPDATE orders SET created_at=datetime('now','-31 minutes')");
  expect(() => vendor.change(id, "accepted")).toThrow();
  expect(expireOrders(db)).toBe(0);
  expect(stock()).toEqual({ quantity: 3, version: 3 });
  expect(buyer.list(false)[0]?.status).toBe("expired");
  const inbox = localOperations(db, "buyer");
  expect(inbox.events()).toHaveLength(2);
  inbox.read();
  expect(inbox.events()[0]?.read_at).toBeTruthy();
  expect(localOperations(db, "stall").events()[0]?.read_at).toBeNull();
  expect(localOperations(db, "other").events()).toHaveLength(0);
});
test.each(["buyer", "stall"])(
  "accepted orders can be cancelled by %s until handoff starts",
  (actor) => {
    const { db, buyer, vendor, input, stock } = setup();
    try {
      const id = buyer.place(input);
      vendor.change(id, "accepted");
      expect(() =>
        db.exec("DELETE FROM vendor_inventory WHERE id='a'"),
      ).toThrow();
      expect(() =>
        db.exec("UPDATE vendor_inventory SET unit='piece' WHERE id='a'"),
      ).toThrow();
      expect(() =>
        db.exec("UPDATE vendor_inventory SET quantity=9999 WHERE id='a'"),
      ).toThrow();
      (actor === "buyer" ? buyer : vendor).change(id, "cancelled");
      expect(stock()?.quantity).toBe(3);
      expect(() => buyer.change(id, "cancelled")).toThrow();
    } finally {
      db.close();
    }
  },
);
test("disputes require participation and an independent reviewer", ({
  onTestFinished,
}) => {
  const { db, buyer, input } = setup();
  onTestFinished(() => db.close());
  const id = buyer.place(input);
  const customer = localOperations(db, "buyer"),
    seller = localOperations(db, "stall"),
    review = localOperations(db, "other");
  const message = "Please check this order";
  expect(() => review.open(id, message)).toThrow();
  expect(() => customer.open(id, "short")).toThrow();
  customer.open(id, message);
  expect(() => customer.open(id, message)).toThrow();
  expect(review.disputes(false)).toHaveLength(0);
  expect(seller.disputes(true)).toHaveLength(0);
  const dispute = review.disputes(true)[0]!;
  expect(() => customer.resolve(dispute.id, "resolved", message)).toThrow();
  expect(() => seller.metrics()).toThrow();
  expect(review.metrics()).toMatchObject({
    open_disputes: 1,
    pending: 1,
    active: 0,
  });
  review.resolve(dispute.id, "resolved", message);
  expect(() => review.resolve(dispute.id, "dismissed", message)).toThrow();
  expect(seller.disputes(false)[0]?.status).toBe("resolved");
  expect(customer.events()[0]?.message).toContain("resolved");
});
