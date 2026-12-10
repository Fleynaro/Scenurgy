import { expect, test } from "@playwright/test";

test("cold menu stays renderer-free and restores keyboard focus after settings", async ({ page }, testInfo) => {
  const requested: string[] = [];
  page.on("request", (request) => { requested.push(request.url()); });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Imagine a world. Shape its story." })).toBeVisible();
  await expect(page.getByRole("button", { name: /New world/ })).toBeDisabled();
  await expect(page.getByRole("button", { name: /Continue/ })).toBeDisabled();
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
  expect(requested.filter((url) => /babylonjs|havok|scene-probe|echo\.worker|studio\/main/i.test(url))).toEqual([]);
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

test("separate Studio lazily starts and releases one real isolated preview", async ({ page }, testInfo) => {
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
