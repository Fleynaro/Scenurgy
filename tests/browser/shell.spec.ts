import { expect, test } from "@playwright/test";

test("cold menu stays renderer-free and restores keyboard focus after settings", async ({
  page,
}, testInfo) => {
  const requested: string[] = [];
  page.on("request", (request) => {
    requested.push(request.url());
  });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Imagine a world. Shape its story." }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "New world" })).toHaveAttribute(
    "href",
    "/world.html",
  );
  await expect(page.getByRole("link", { name: "Continue" })).toHaveAttribute(
    "href",
    "/world.html?continue=1",
  );
  const settings = page.getByRole("button", { name: "Settings" });
  await settings.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByLabel("High contrast")).toBeFocused();
  await page.getByLabel("High contrast").check();
  await page.getByLabel("Reduce motion").check();
  await expect(page.locator("html")).toHaveAttribute("data-contrast", "high");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await expect(settings).toBeFocused();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-motion", "reduced");
  // Cold menu must not fetch Babylon, Havok, worker or Studio code even on a
  // production build; otherwise the first-paint separation is illusory.
  expect(
    requested.filter((url) =>
      /babylonjs|havok|scene-probe|(?:echo|compute)\.worker|\/terrain[-.][^/]*\.(?:ts|js)|terrain=1|studio\/main/i.test(
        url,
      ),
    ),
  ).toEqual([]);
  await page.setViewportSize({ width: 360, height: 800 });
  await expect(page.getByRole("link", { name: /Run engine preview/ })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.screenshot({ path: testInfo.outputPath("shell-mobile.png"), fullPage: true });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByLabel("High contrast").uncheck();
  await page.getByLabel("Reduce motion").uncheck();
  await page.getByRole("button", { name: "Done" }).click();
  const preview = await page.getByRole("link", { name: /Run engine preview/ }).boundingBox();
  expect(preview).not.toBeNull();
  if (preview === null) throw new Error("Missing preview action");
  expect(preview.y + preview.height).toBeLessThanOrEqual(800);
  await page.screenshot({ path: testInfo.outputPath("shell-desktop.png"), fullPage: true });
});

// These checks cover the handoff, not terrain rendering, which has its own
// browser fixture. Disabling script here proves that no shell logic, WebGL
// context or worker is needed just to discover and enter the demo.
test.describe("native terrain demo link", () => {
  test.use({ javaScriptEnabled: false });

  test("is keyboard reachable and fits narrow and desktop menus", async ({ page }) => {
    await page.goto("/");
    const menu = page.getByRole("navigation", { name: "Main menu" });
    const demo = menu.getByRole("link", { name: "Explore terrain demo" });
    // The handoff selects a reproducible showcase, without rewriting arbitrary user seeds.
    await expect(demo).toHaveAttribute("href", "/probe.html?terrain=1&seed=41017");
    for (const width of [240, 360, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      // Body scrollWidth alone can miss text clipped inside the decorative
      // hero. Check the actual control and its content, not just the viewport.
      const bounds = await demo.boundingBox();
      if (bounds === null) throw new Error("Missing terrain demo control");
      expect(bounds.x).toBeGreaterThanOrEqual(0);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
      expect(bounds.y + bounds.height).toBeLessThanOrEqual(800);
      expect(bounds.height).toBeGreaterThanOrEqual(44);
      expect(await demo.evaluate((link) => link.scrollWidth <= link.clientWidth)).toBe(true);
    }
    await expect(menu.getByRole("link", { name: "New world" })).toBeVisible();
    await expect(menu.getByRole("link", { name: "Continue" })).toBeVisible();
    // Start in ordinary document tab order, rather than forcing focus on
    // the target: a link buried behind an unreachable control would fail.
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Scenurgy home" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(menu.getByRole("link", { name: "New world" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(menu.getByRole("link", { name: "Continue" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(demo).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/probe\.html\?terrain=1&seed=41017$/u);
  });
});

test("separate Studio lazily starts and releases one real isolated preview", async ({
  page,
}, testInfo) => {
  await page.goto("/studio.html");
  await expect(page.getByRole("heading", { name: "Foundation lab" })).toBeVisible();
  const opener = page.getByRole("button", { name: "Open isolated preview" });
  await expect(page.getByLabel("Physics and PBR reference scene")).not.toBeVisible();
  await opener.click();
  const status = page.getByRole("status", { name: "Foundation status" });
  await expect(status).toHaveText(/Foundation ready|Foundation failed/, { timeout: 45_000 });
  await expect(status).toHaveText("Foundation ready");
  await expect(opener).toBeDisabled();
  await expect(page.getByLabel("Physics and PBR reference scene")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("studio-preview.png"), fullPage: true });
  await page.getByRole("button", { name: "Release probe resources" }).click();
  await expect(status).toHaveText("Resources released");
});
