import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";

test("buyer account, private application and sign out", async ({
  page,
}, info) => {
  test.setTimeout(120000);
  const stall = "Test stall " + info.project.name;
  const email = randomUUID() + "@example.invalid";
  const password = randomUUID();
  const main = page.getByRole("main");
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
  await admin.close();
  expect(review(approve ? "reject" : "approve", String(owner)).status).toBe(1);
  await page.goto("/account");
  await expect(main).toContainText(approve ? "Approved" : "Declined");
  await main.getByRole("link", { name: "View application" }).click();
  await expect(main).toContainText(
    approve
      ? "Listings and orders are still closed"
      : "Resubmissions are closed",
  );
  await check("reviewed");
  if (!approve) {
    await page.goto("/vendor");
    await expect(button("Add item")).toHaveCount(0);
    return;
  }
  await main.getByText("Manage inventory").click();
  await button("Add item").click();
  const modal = page.getByRole("dialog");
  await modal.locator("[name=name]").fill("Tomatoes");
  await modal.locator("[name=quantity]").fill("12");
  await modal.locator("[name=price]").fill("42.50");
  await modal.getByText("Save item").click();
  const item = main.getByRole("article").filter({ hasText: "Tomatoes" });
  await expect(item).toBeVisible();
  await page.reload();
  await check("inventory");
  await page.setViewportSize({ width: 360, height: 800 });
  await item.getByText("Edit", { exact: true }).click();
  await modal.locator("[name=active]").uncheck();
  await modal.getByText("Save item").click();
  await expect(item).toContainText("Paused");
  await check("paused");
  await item.getByText("Remove", { exact: true }).click();
  await modal.getByText("Confirm removal").click();
  await expect(item).toHaveCount(0);
});
