import { chromium, expect } from "@playwright/test";
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 360, height: 800 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url());
  });
  page.on("dialog", (d) => d.accept());
  await page.goto(new URL("../tools/pilot.html", import.meta.url).href);
  const field = (k) => page.locator('[name="' + k + '"]');
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  async function record(ref, failed = false) {
    for (const [k, v] of Object.entries({
      ref,
      vendor: "V1",
      buyer: "B1",
      fees: failed ? "0" : "3.25",
      cost: failed ? "18" : "1",
    }))
      await field(k).fill(v);
    if (failed) {
      await field("method").selectOption("Delivery");
      await field("outcome").selectOption("Failed delivery");
    } else await field("sale").fill("65");
    await click("Save outcome");
  }
  await record("R1");
  await record("R1");
  await expect(page.getByRole("status")).toContainText("already used");
  await record("R2");
  await record("R3", true);
  await page.reload();
  const result = page.locator("article");
  await expect(result.first()).toContainText(
    "₹130.00 sales · ₹4.50 contribution · 1 repeat",
  );
  await expect(result.last()).toContainText(
    "₹0.00 sales · -₹18.00 contribution",
  );
  await click("Edit R3");
  await field("cost").fill("20");
  await click("Save outcome");
  await expect(result.last()).toContainText("-₹20.00");
  const download = page.waitForEvent("download");
  await click("Export backup");
  const path = await (await download).path();
  await click("Clear local log");
  await expect(page.locator("tbody tr")).toHaveCount(0);
  for (let i = 0; i < 2; i++) {
    await page.locator("#file").setInputFiles(path);
    await expect(page.locator("tbody tr")).toHaveCount(3);
  }
  await click("Edit R3");
  await field("cost").fill("25");
  await click("Save outcome");
  await page.locator("#file").setInputFiles(path);
  await expect(page.getByRole("status")).toContainText(
    "Conflicting reservation",
  );
  await expect(result.last()).toContainText("-₹25.00");
  await click("Remove R3");
  await expect(result.last()).toContainText("No entries");
  for (const width of [320, 360, 768, 1280]) {
    await page.setViewportSize({ width, height: 850 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  expect(errors).toEqual([]);
  console.log("Offline pilot checks passed");
} finally {
  await browser.close();
}
