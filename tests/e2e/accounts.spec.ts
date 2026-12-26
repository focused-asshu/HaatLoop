import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";

test("buyer account, private application and sign out", async ({
  page,
}, info) => {
  test.setTimeout(210000);
  const stall = "Test stall " + info.project.name;
  const email = randomUUID() + "@example.invalid";
  const password = randomUUID();
  const main = page.getByRole("main");
  async function capture(target: typeof page, name: string) {
    const original = target.viewportSize()!;
    for (const width of [320, 390, 768, 1280]) {
      await target.setViewportSize({ width, height: 850 });
      expect(
        await target.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        name + " at " + width,
      ).toBe(true);
      if (width === 390 || width === 1280)
        await target.screenshot({
          path: info.outputPath(name + "-" + width + ".png"),
          fullPage: true,
        });
    }
    await target.setViewportSize(original);
  }
  const button = (name: string) =>
    main.getByRole("button", { name, exact: true });
  const credentials = async () => {
    await main.locator("[name=email]").fill(email);
    await main.locator("[name=password]").fill(password);
  };
  async function check(name: string) {
    await page.screenshot({
      path: info.outputPath(name + ".png"),
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(violations.map((v) => v.id)).toEqual([]);
  }
  await page.goto("/vendor/onboarding");
  await expect(page).toHaveURL("/account");
  await main.getByRole("link", { name: "Create account" }).click();
  await expect(button("Create account")).toBeVisible();
  await check("signup");
  await credentials();
  await button("Create account").click();
  await expect(main).toContainText(email, { timeout: 15000 });
  const cookie = (await page.context().cookies()).find(
    (c) => c.name === "hl-access",
  );
  expect(cookie?.httpOnly).toBe(true);
  await main.getByRole("link", { name: "Apply as a vendor" }).click();
  await expect(button("Submit application")).toBeVisible();
  await check("onboarding");
  for (const [name, value] of Object.entries({
    stallName: stall,
    market: "Sample market",
    city: "Pune",
    state: "Maharashtra",
    pincode: "411001",
    phone: "9000000000",
  })) {
    await main.locator("[name=" + name + "]").fill(value);
  }
  await main.locator("[name=consent]").check();
  await button("Submit application").click();
  await expect(main.getByRole("alert")).toContainText("Choose at least one");
  await main.locator("[name=pickup]").check();
  await main.locator("[name=delivery]").check();
  await button("Submit application").click();
  await expect(main).toContainText("Pending review");
  await page.reload();
  await expect(main).toContainText("Test stall");
  await check("pending");
  await page.goto("/account");
  await button("Sign out").click();
  await expect(button("Sign in")).toBeVisible();
  await page.goto("/vendor/onboarding");
  await expect(page).toHaveURL("/account");
  await credentials();
  await button("Sign in").click();
  await expect(main).toContainText("Pending review");

  const path = process.env.HAATLOOP_E2E_DB!;
  const db = new DatabaseSync(path, { readOnly: true });
  const owner = db.prepare("SELECT id FROM users WHERE email=?").get(email)?.id;
  db.close();
  expect(owner).toBeTruthy();
  const review = (...args: string[]) =>
    spawnSync(process.execPath, ["scripts/review-vendors.mjs", ...args], {
      encoding: "utf8",
      env: { ...process.env, HAATLOOP_AUTH: "local", HAATLOOP_DB_PATH: path },
    });
  expect(review("list").stdout).toContain(String(owner));
  const approve = info.project.name === "chromium-desktop";
  await page.goto("/admin");
  await expect(main).not.toContainText(stall);
  const admin = await page
    .context()
    .browser()!
    .newPage({ viewport: page.viewportSize()! });
  const staff = randomUUID() + "@example.invalid";
  await admin.goto("/account?mode=signup");
  await admin.locator("[name=email]").fill(staff);
  await admin.locator("[name=password]").fill(randomUUID());
  await admin.getByRole("button", { name: "Create account" }).click();
  await expect(admin.locator("main")).toContainText(staff, { timeout: 15000 });
  expect(review("grant", staff).status).toBe(0);
  await admin.reload();
  await admin.getByText("Review vendor applications").click();
  const entry = admin.getByRole("article").filter({ hasText: stall });
  await expect(entry).toBeVisible();
  if (approve) await capture(admin, "dashboard");
  await admin.screenshot({
    path: info.outputPath("admin.png"),
    fullPage: true,
  });
  expect(
    await admin.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  const action = entry.getByRole("button", {
    name: approve ? "Approve" : "Decline",
    exact: true,
  });
  await action.click();
  await admin.getByRole("button", { name: "Cancel" }).click();
  await action.click();
  await admin
    .getByRole("button", {
      name: approve ? "Confirm approval" : "Confirm decline",
    })
    .click();
  await expect(admin.getByText(/Decision saved/)).toBeVisible();
  await admin.goto("/admin?status=all");
  await expect(entry).toContainText(approve ? "Approved" : "Declined");
  expect(review("revoke", staff).status).toBe(0);
  await admin.reload();
  await expect(admin.locator("main")).not.toContainText(stall);
  if (!approve) await admin.close();
  expect(review(approve ? "reject" : "approve", String(owner)).status).toBe(1);
  await page.goto("/account");
  await expect(main).toContainText(approve ? "Approved" : "Declined");
  await main.getByRole("link", { name: "View application" }).click();
  await expect(main).toContainText(
    approve ? "Open your stall" : "Resubmissions are closed",
  );
  await check("reviewed");
  if (!approve) {
    await page.goto("/vendor");
    await expect(button("Add item")).toHaveCount(0);
    return;
  }
  await main.getByText("Manage inventory").click();
  await main.getByText("Manage stall").click();
  await main.locator("[name=description]").fill("Fresh seasonal produce");
  await main.locator("[name=hours]").fill("7 am to noon");
  await main.locator("[name=is_open]").check();
  await button("Save profile").click();
  await expect(main).toContainText(/profile saved/i);
  await page.reload();
  await expect(main.locator("[name=is_open]")).toBeChecked();
  await check("stall");
  await page.goto("/vendor");
  await button("Add item").click();
  const modal = page.getByRole("dialog");
  await modal.locator("[name=name]").fill("Tomatoes");
  await modal.locator("[name=quantity]").fill("12");
  await modal.locator("[name=price]").fill("42.50");
  await modal.locator("[name=category]").selectOption("vegetables");
  await modal.locator("[name=published]").check();
  await modal.locator("[name=photo]").setInputFiles({
    name: "item.png",
    mimeType: "image/png",
    buffer: await page.screenshot({
      clip: { x: 0, y: 0, width: 40, height: 40 },
    }),
  });
  await modal.getByText("Save item").click();
  const item = main.getByRole("article").filter({ hasText: "Tomatoes" });
  await expect(item).toBeVisible();
  await page.reload();
  await check("inventory");
  await capture(page, "stock");
  const shopper = await page
    .context()
    .browser()!
    .newPage({ viewport: { width: 360, height: 800 } });
  await shopper.goto("/marketplace");
  const card = shopper.getByRole("article").filter({ hasText: stall });
  await expect(card).toBeVisible();
  await expect(card.locator("img").first()).toHaveJSProperty("complete", true);
  await shopper.getByRole("button", { name: /Vegetables/ }).click();
  await card.getByText("Stall details").click();
  await expect(card).toContainText("Fresh seasonal produce");
  await shopper.getByRole("searchbox").fill("zzz");
  await expect(card).toHaveCount(0);
  await shopper.getByRole("searchbox").fill("tomatoes");
  await expect(card).toBeVisible();
  expect(
    await shopper.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await shopper.screenshot({
    path: info.outputPath("live.png"),
    fullPage: true,
  });
  const customer = randomUUID() + "@example.invalid";
  await shopper.goto("/account?mode=signup");
  await shopper.locator("[name=email]").fill(customer);
  await shopper.locator("[name=password]").fill(randomUUID());
  await shopper.getByRole("button", { name: "Create account" }).click();
  await expect(shopper.locator("main")).toContainText(customer);
  for (const flow of [
    "pickup",
    "delivery",
    "cancel",
    "acceptedCancel",
    "expiry",
  ]) {
    const method = flow === "delivery" ? "delivery" : "pickup";
    await shopper.goto("/marketplace");
    await card.getByText("Add to cart").click();
    await expect(card).toContainText("Added to cart");
    await shopper.goto("/cart");
    await shopper.locator("[name=method]").selectOption(method);
    await shopper
      .locator("[name=time]")
      .fill(new Date(Date.now() + 86400000).toISOString().slice(0, 16));
    await shopper.locator("[name=phone]").fill("9111111111");
    if (method === "delivery")
      await shopper
        .locator("[name=address]")
        .fill("123 Sample market Pune 411001");
    expect(
      await shopper.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    if (flow === "delivery") await capture(shopper, "checkout");
    await shopper.getByText("Place order", { exact: true }).click();
    await expect(shopper.locator("main")).toContainText(
      "Awaiting confirmation",
      { timeout: 12000 },
    );
    expect(
      await shopper.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    if (flow === "delivery") await capture(shopper, "tracking");
    if (flow === "expiry") {
      const fixture = new DatabaseSync(path);
      fixture
        .prepare(
          "update orders set created_at=? where owner_id=? and status='pending'",
        )
        .run(new Date(Date.now() - 1900000).toISOString(), String(owner));
      fixture.close();
      await shopper.goto("/orders?view=history");
      await expect(shopper.locator("main")).toContainText("Expired");
      continue;
    }
    if (flow === "acceptedCancel") {
      await page.goto("/vendor/orders");
      await button("Accept order").click();
      await expect(button("Mark ready for pickup")).toBeVisible();
      await shopper.reload();
    }
    if (flow === "cancel" || flow === "acceptedCancel") {
      await shopper
        .locator("summary")
        .filter({ hasText: "Cancel request" })
        .click();
      await shopper.getByRole("button", { name: "Cancel request" }).click();
      await expect(shopper.locator("main")).toContainText("No active orders");
      await shopper.goto("/orders?view=history");
      await expect(shopper.getByRole("article").first()).toContainText(
        "Cancelled",
      );
      continue;
    }
    await page.goto("/vendor/orders");
    await expect(main).toContainText("₹42.50");
    await check(method + "-request");
    if (method === "delivery") {
      await page.goto("/vendor/orders?method=delivery&stage=pending");
      await expect(main).toContainText("To confirm (1)");
    }
    await button("Accept order").click();
    await button(
      method === "pickup" ? "Mark ready for pickup" : "Mark out for delivery",
    ).click();
    await expect(main.locator("article strong").first()).toHaveText(
      method === "pickup" ? "Ready for pickup" : "Out for delivery",
    );
    await shopper.reload();
    await expect(shopper.locator("[aria-current=step]")).toHaveText(
      method === "pickup" ? "Ready for pickup" : "Out for delivery",
    );
    await main.locator("summary").filter({ hasText: "Complete order" }).click();
    await button("Complete order").click();
    await expect(main).toContainText("No active orders");
    await shopper.goto("/orders?view=history");
    await expect(shopper.getByRole("article").first()).toContainText(
      "Completed",
    );
  }
  await page.goto("/vendor/analytics?days=7");
  await expect(main).toContainText("Stall performance");
  await expect(main).toContainText("₹85");
  await check("analytics");
  await page.goto("/vendor/orders");
  const reason = "Pickup quantity did not match the receipt";
  const issue = shopper
    .getByRole("article")
    .filter({ hasText: "Completed" })
    .first();
  await issue.getByText("Report an issue").click();
  await issue.locator("[name=reason]").fill(reason);
  await issue.getByText("Submit issue").click();
  await expect(shopper.locator("main")).toContainText("Issue sent for review");
  expect(review("grant", staff).status).toBe(0);
  await admin.goto("/admin");
  const ticket = admin.getByRole("article").filter({ hasText: reason });
  await ticket.locator("[name=decision]").selectOption("resolved");
  await ticket
    .locator("[name=note]")
    .fill("The stall confirmed the replacement.");
  await ticket.getByText("Save decision").click();
  await expect(admin.locator("main")).toContainText("Dispute decision saved");
  await admin.close();
  await shopper.reload();
  await expect(shopper.locator("main")).toContainText(
    "confirmed the replacement",
  );
  await shopper.goto("/notifications");
  await shopper.getByText("Mark all as read").click();
  await expect(shopper.locator("main")).toContainText("0 unread");
  await shopper.goto("/marketplace");
  await expect(card).toContainText("10 kg");
  await page.goto("/vendor");
  await page.setViewportSize({ width: 360, height: 800 });
  await item.getByText("Edit", { exact: true }).click();
  await modal.locator("[name=active]").uncheck();
  await modal.getByText("Save item").click();
  await expect(item).toContainText("Paused");
  await check("paused");
  await shopper.reload();
  await expect(shopper.getByText(stall)).toHaveCount(0);
  await shopper.close();
  await item.getByText("Remove", { exact: true }).click();
  await modal.getByText("Confirm removal").click();
  await expect(item).toHaveCount(0);
});
