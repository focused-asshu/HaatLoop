import { test, expect } from "@playwright/test";
test("market illustration moves once and respects reduced motion", async ({
  page,
}, info) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await expect(page.locator("video")).toHaveCount(0);
  await page.getByText("See the journey").click();
  const scene = page.locator("#neighbourhood");
  await expect(scene).toBeInViewport();
  await expect
    .poll(() =>
      scene.evaluate((el) => el.getAnimations({ subtree: true }).length),
    )
    .toBeGreaterThan(0);
  await scene.evaluate((el) =>
    Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)),
  );
  await scene.screenshot({ path: info.outputPath("scene.png") });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect
    .poll(() =>
      scene.evaluate((el) => el.getAnimations({ subtree: true }).length),
    )
    .toBe(0);
});
