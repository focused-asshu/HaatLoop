import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { gzipSync } from "node:zlib";
import { writeFileSync } from "node:fs";

const browser = await chromium.launch();
const report = [];
try {
  for (const width of [1366, 390]) {
    for (const route of [
      "home",
      "how-it-works",
      "for-vendors",
      "marketplace",
    ]) {
      const context = await browser.newContext({
        viewport: { width, height: width === 390 ? 844 : 768 },
        reducedMotion: "reduce",
      });
      const page = await context.newPage();
      const scripts = new Map();
      page.on("response", (response) => {
        if (response.request().resourceType() === "script")
          scripts.set(
            response.url(),
            response.body().then((body) => gzipSync(body).length),
          );
      });
      await page.goto(
        "http://127.0.0.1:3100/" + (route === "home" ? "" : route),
        { waitUntil: "networkidle" },
      );
      await page.evaluate(() => document.fonts.ready);
      const entry = {
        route,
        width,
        externalGzipBytes: (await Promise.all(scripts.values())).reduce(
          (sum, n) => sum + n,
          0,
        ),
      };
      const capture = (name, fullPage = false) =>
        page.screenshot({
          path: "docs/screenshots/1b-" + name + "-" + width + ".jpg",
          quality: 78,
          fullPage,
        });
      await capture(route);
      if (route !== "home") await capture(route + "-full", true);
      entry.smallTargets = await page
        .locator(
          "a:visible,button:visible,summary:visible,input:visible,select:visible",
        )
        .evaluateAll((nodes) =>
          nodes
            .filter((n) => n.offsetWidth < 44 || n.offsetHeight < 44)
            .map((n) => n.innerText),
        );
      const scan = async () =>
        (
          await new AxeBuilder({ page })
            .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
            .analyze()
        ).violations.map((v) => v.id);
      entry.axe = await scan();
      if (route === "marketplace") {
        await page.getByRole("button", { name: "Fruit", exact: true }).click();
        await page.getByRole("combobox").selectOption("price-asc");
        await capture("filtered", true);
        await page
          .getByRole("button", { name: "View Lemons demo details" })
          .click();
        await capture("dialog");
        entry.dialogAxe = await scan();
        await page.getByRole("radio", { name: "Home delivery" }).check();
        await capture("delivery");
        entry.deliveryAxe = await scan();
      }
      report.push(entry);
      await context.close();
    }
  }
  writeFileSync(
    "docs/public-pages.json",
    JSON.stringify(report, null, 2) + "\n",
  );
  console.table(report);
} finally {
  await browser.close();
}
