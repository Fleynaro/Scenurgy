import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { test as renderTest } from "./render-test";

const path = "/models.html";
const cover = '[data-builder="settlement/gable-cottage"] .model-cover';
/** @param page - Live production or development workbench. Wait for geometry, textures and shader readiness. */
async function painted(page: Page) {
  await expect(page.locator(".stage-info")).toContainText("triangles", { timeout: 30000 });
  await expect(page.getByLabel("3D model")).toHaveAttribute("data-ready", "true", {
    timeout: 30000,
  });
}

test("a lazy catalog keeps stills, enlargement, optional azimuth and generation independent", async ({
  page,
}, info) => {
  const requests: string[] = [];
  page.on("request", (req) => requests.push(req.url()));
  await page.goto("/");
  const origin = await page.evaluate(() => performance.timeOrigin);
  await expect(page.getByRole("link", { name: "Asset Browser" })).toBeVisible();
  expect(page.workers()).toHaveLength(0);
  expect(requests.some((r) => /gallery\.worker|GalleryScreen|asset-packs|\.glb/u.test(r))).toBe(
    false,
  );
  await page.getByRole("link", { name: "Asset Browser" }).click();
  await expect(page.getByRole("heading", { name: "Asset Browser" })).toBeVisible({
    timeout: 30000,
  });
  await expect(page).toHaveTitle("Scenurgy | Asset Browser");
  await expect(page.locator(cover + " img")).toBeVisible({ timeout: 30000 });
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(page.workers()).toHaveLength(1);
  await expect(page.locator("canvas")).toHaveCount(0);
  const count = await page.getByRole("article").count();
  expect(count).toBeGreaterThanOrEqual(35);
  expect(await page.locator(".model-cover img").count()).toBeLessThan(count);
  for (const pack of ["nature", "furniture", "settlement", "levels", "star-wars", "vehicles"])
    await expect(page.getByLabel("Asset pack").locator('option[value="' + pack + '"]')).toHaveCount(
      1,
    );
  for (const key of [
    "atlas/kestrel",
    "meridian/tidemark",
    "base/beveled-box",
    "nature/evergreen",
    "nature/vegetation-scatter",
    "interior/joinery-chair",
    "interior/joinery-table",
  ])
    await expect(page.locator('[data-builder="' + key + '"]')).toHaveCount(0);
  await expect(page.locator(".model-cover img").nth(3)).toBeVisible({ timeout: 15000 });
  await page.screenshot({ path: info.outputPath("library.png") });
  const slot = page.locator(cover);
  await slot.hover({ position: { x: 7, y: 58 } });
  await expect(page.locator(".preview-frames")).toHaveCount(0);
  const enlarge = page.getByRole("button", {
    name: "Enlarge preview for Gable cottage",
    exact: true,
  });
  await enlarge.click();
  const modal = page.getByRole("dialog", { name: "Gable cottage preview" }),
    strip = modal.locator(".preview-frames");
  await expect(modal).toBeVisible();
  await expect(modal.getByRole("img", { name: "Preview of Gable cottage" })).toBeVisible();
  await expect(strip).toHaveCount(0);
  await expect(page.locator("canvas")).toHaveCount(0);
  await expect(page).toHaveURL(/\/models\.html$/u);
  await modal.getByRole("button", { name: "Enable turntable" }).click();
  await expect(strip).toHaveAttribute("data-frame", "0", { timeout: 15000 });
  const stage = modal.locator(".preview-stage");
  await stage.hover({ position: { x: 7, y: 58 } });
  const first = await stage.screenshot();
  await stage.hover();
  await expect(strip).toHaveAttribute("data-frame", /^(11|12)$/u);
  expect((await stage.screenshot()).equals(first)).toBe(false);
  const angle = modal.getByRole("slider", { name: "View angle" });
  await angle.focus();
  await angle.press("End");
  await expect(strip).toHaveAttribute("data-frame", "23");
  await page.keyboard.press("Escape");
  await expect(modal).toHaveCount(0);
  await expect(enlarge).toBeFocused();
  await page.getByRole("button", { name: "Favorite Gable cottage", exact: true }).click();
  await page.getByRole("button", { name: "Favorites", exact: true }).click();
  await expect(page.getByRole("article")).toHaveCount(1);
  await page.getByRole("button", { name: "Clear all" }).click();
  const search = page.getByLabel("Search models");
  await search.fill("Spindle dining CHAIR");
  await expect(page.getByRole("article")).toHaveCount(1);
  await expect(page.getByRole("link", { name: "Spindle dining chair" })).toBeVisible();
  await search.fill("zzzzz");
  await expect(page.getByText("No matching models")).toBeVisible();
  await page.getByRole("button", { name: "Reset filters" }).click();
  await page.getByLabel("Preview loading").selectOption("manual");
  const heavy = page.locator('[data-builder="cosmos/space-system"]');
  const corridor = page.locator('[data-builder="levels/corridor"]');
  await expect(corridor.locator(".model-cover")).toHaveAttribute("data-preview-source", "bundled");
  const corridorPreview = corridor.getByRole("button", { name: /^Enlarge preview for/u });
  await corridorPreview.click();
  const corridorDialog = page.getByRole("dialog");
  await expect(corridorDialog.getByRole("img")).toBeVisible();
  await expect(corridorDialog.getByRole("button", { name: "Enable turntable" })).toHaveCount(0);
  await corridorDialog.getByRole("button", { name: "Close preview" }).click();
  await expect(corridor.locator(".model-cover")).toHaveAttribute("data-preview-source", "bundled");
  await expect(heavy.locator(".model-cover")).toHaveAttribute("data-preview-source", "bundled");
  await expect(heavy.locator("img")).toHaveCount(1);
  const generate = heavy.getByRole("button", { name: "Generate preview for Space system" });
  await generate.focus();
  await expect(generate).toHaveCSS("opacity", "1");
  await generate.press("Enter");
  await expect(heavy.locator(".model-cover")).toHaveAttribute("data-preview-source", "generated", {
    timeout: 30000,
  });
  await page.getByRole("link", { name: "Main menu" }).click();
  await expect.poll(() => page.workers().length).toBe(0);
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(origin);
});

renderTest("an isolated view replaces geometry, retains navigation and inspects the current part", async ({
  page,
}, info) => {
  await page.goto(path);
  await page.getByLabel("Asset pack").selectOption("settlement");
  await page.getByRole("button", { name: "Architecture", exact: true }).click();
  await page.getByRole("link", { name: "Gable cottage", exact: true }).click();
  await painted(page);
  const canvas = page.getByLabel("3D model");
  const original = await canvas.elementHandle();
  const status = page.locator(".stage-info");
  const first = await status.getAttribute("data-triangles");
  if (!first) throw Error("No installed geometry");
  await page.screenshot({ path: info.outputPath("workbench.png") });
  await page.getByLabel("Preset", { exact: true }).selectOption("1");
  await expect(status).not.toHaveAttribute("data-triangles", first, { timeout: 15000 });
  await painted(page);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(status).toHaveAttribute("data-triangles", first, { timeout: 15000 });
  await page.getByLabel("Live update").uncheck();
  await page.getByLabel("Geometry view").selectOption("timber");
  await expect(status).toHaveText("Draft not applied");
  await page.getByRole("button", { name: "Regenerate", exact: true }).click();
  await painted(page);
  await expect(status).not.toHaveAttribute("data-triangles", first);
  // Use the complete cottage for optical picking; the exposed joinery is sparse.
  await page.getByLabel("Geometry view").selectOption("assembly");
  await page.getByRole("button", { name: "Regenerate", exact: true }).click();
  await painted(page);
  await expect(status).toHaveAttribute("data-triangles", first);
  expect(await original?.evaluate((n) => n.isConnected)).toBe(true);
  const day = await canvas.screenshot();
  await page.getByRole("button", { name: "Night", exact: true }).click();
  await painted(page);
  expect((await canvas.screenshot()).equals(day)).toBe(false);
  await page.getByLabel("Camera angle").selectOption("front");
  await page.getByRole("button", { name: "Wireframe", exact: true }).click();
  await expect(page.getByRole("button", { name: "Wireframe", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByRole("button", { name: "Wireframe", exact: true }).click();
  await page.getByRole("button", { name: "Fit model", exact: true }).click();
  await painted(page);
  await canvas.click();
  await expect(page.locator(".part-info")).toBeVisible();
  await page.getByRole("button", { name: "Isolate", exact: true }).click();
  await expect(page.getByRole("button", { name: "Isolate", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save PNG" }).click();
  expect((await download).suggestedFilename()).toMatch(/\.png$/u);
  await page.getByRole("link", { name: "Back to models" }).click();
  await expect(page.getByLabel("Asset pack")).toHaveValue("settlement");
  await expect(page.getByRole("button", { name: "Architecture", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator("canvas")).toHaveCount(0);
});

test("narrow cards remain reachable and custom settings stay separate from built-in examples", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(path);
  await expect(page.locator(".model-cover img").first()).toBeVisible({ timeout: 30000 });
  expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(390);
  expect(
    await page
      .locator(".category-bar button")
      .evaluateAll((buttons) => buttons.every((b) => b.scrollWidth <= b.clientWidth + 1)),
  ).toBe(true);
  await page.screenshot({ path: info.outputPath("library-mobile.png") });
  await page.getByRole("link", { name: "Spindle dining chair", exact: true }).click();
  await painted(page);
  await page.getByLabel("Preset", { exact: true }).selectOption({ label: "Country ash" });
  await expect(page.getByLabel("Frame stain hex", { exact: true })).toHaveValue("#D1AC7C");
  const exported = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save settings" }).click();
  const file = await (await exported).path();
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(page.getByLabel("Frame stain hex", { exact: true })).toHaveValue("#884A2D");
  await page.getByLabel("Load settings file").setInputFiles(file);
  await expect(page.getByLabel("Frame stain hex", { exact: true })).toHaveValue("#D1AC7C");
  await page.getByLabel("Load settings file").setInputFiles({
    name: "foreign.json",
    mimeType: "application/json",
    buffer: Buffer.from('{"builder":"foreign/chair","version":1,"values":{}}'),
  });
  await expect(page.getByText("Choose a settings file for this builder.")).toBeVisible();
  await expect(page.getByLabel("Frame stain hex", { exact: true })).toHaveValue("#D1AC7C");
  expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(390);
});
