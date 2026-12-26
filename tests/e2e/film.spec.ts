import { test, expect } from "@playwright/test";

test("market film loads only on request and supports both languages", async ({
  page,
}, info) => {
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith(".mp4")) requests.push(request.url());
  });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  const video = page.locator("#film video");
  await expect(video).toHaveJSProperty("readyState", 0);
  expect(requests).toHaveLength(0);
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.timeline === document.timeline)
        .map((a) => a.finished.catch(() => {})),
    ),
  );
  for (const width of info.project.name.endsWith("desktop")
    ? [1280, 900, 768]
    : [360, 320]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({ path: info.outputPath("hero-" + width + ".png") });
  }
  await page.getByText("Watch the film").click();
  await expect(page.locator("#film")).toBeInViewport();
  await page
    .locator(".story-grid")
    .screenshot({ path: info.outputPath("film.png"), animations: "disabled" });
  for (const language of ["English", "Hindi"]) {
    if (language === "Hindi")
      await page.getByRole("button", { name: "हिन्दी" }).click();
    await video.evaluate((v) => {
      (v as HTMLVideoElement).muted = true;
    });
    await page
      .getByRole("button", { name: "Play HaatLoop film in " + language })
      .click();
    await expect
      .poll(() => video.evaluate((v) => (v as HTMLVideoElement).currentTime))
      .toBeGreaterThan(0);
    await video.evaluate((v) => {
      const player = v as HTMLVideoElement;
      player.pause();
      player.textTracks[0]!.mode = "hidden";
    });
    await expect
      .poll(() =>
        video.evaluate(
          (v) => (v as HTMLVideoElement).textTracks[0]?.cues?.length ?? 0,
        ),
      )
      .toBeGreaterThan(0);
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.locator(".hero-line").first()).toHaveCSS(
    "animation-name",
    "none",
  );
});
