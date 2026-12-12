import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

const views = ["front", "back", "left", "right", "top", "bottom", "perspective"] as const;

test("Vehicles filters controls, edits paint and compares the same car at three levels", async ({
  page,
}, info) => {
  await page.goto("/models.html");
  const pack = page.getByLabel("Asset pack");
  await pack.selectOption("vehicles");
  await expect(pack).toHaveValue("vehicles");
  const path = "/models.html?model=vehicles%2Fmodern-car";
  const card = page.getByRole("link", { name: "Modern car", exact: true });
  await expect(card).toHaveAttribute("href", path);
  await card.click();
  await expect(page).toHaveURL((url) => url.pathname + url.search === path);
  await expect(page.getByRole("heading", { name: "Modern car", exact: true })).toBeVisible({
    timeout: 30_000,
  });

  const canvas = page.getByLabel("3D model");
  const status = page.getByRole("region", { name: "Model preview" }).getByRole("status");
  const preset = page.getByLabel("Preset", { exact: true });
  const group = page.getByLabel("Parameter group");
  const detail = page.getByLabel("Geometry detail");
  const paint = page.getByLabel("Body paint", { exact: true });
  const hex = page.getByLabel("Body paint hex");
  const length = page.getByRole("slider", { name: "Body length", exact: true });

  /** @returns The count measured after the worker result replaces the previous draft. */
  async function triangles() {
    await expect(status).toContainText("triangles", { timeout: 30_000 });
    await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30_000 });
    const count = Number(await status.getAttribute("data-triangles"));
    expect(count).toBeGreaterThan(0);
    return count;
  }

  /** @returns The regenerated mesh count. Manual mode prevents a delayed
   * live build from replacing the result between readiness and export. */
  async function rebuild() {
    await expect(status).toHaveText("Draft not applied");
    await page.getByRole("button", { name: "Regenerate", exact: true }).click();
    return triangles();
  }

  /** @param view - Native fixed workbench camera.
   * @param variant - Capture prefix for the selected level or edited car.
   * @returns Digest of the downloaded frame, independent of UI captions. */
  async function capture(view: (typeof views)[number], variant: string) {
    // The menu resets to its placeholder after dispatching each camera action.
    await page.getByLabel("Camera angle").selectOption(view);
    await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30_000 });
    const pending = page.waitForEvent("download");
    await page.getByRole("button", { name: "Save PNG" }).click();
    const file = variant + "-" + view + ".png";
    const output = info.outputPath(file);
    await (await pending).saveAs(output);
    await info.attach(file, { path: output, contentType: "image/png" });
    return createHash("sha256")
      .update(await readFile(output))
      .digest("hex");
  }

  await triangles();
  await page.getByLabel("Live update").uncheck();
  await expect(preset.locator("option")).toHaveCount(28);
  await expect(preset).toHaveValue("0");
  await expect(preset.locator("option:checked")).toHaveText("Carmine S · Sports sedan");
  const tiles = page.getByRole("group", { name: "Preset previews" });
  await expect(tiles).toHaveCount(0);
  await page.getByRole("button", { name: "Browse 28 presets" }).click();
  await expect(tiles.getByRole("button")).toHaveCount(28);
  const tile = tiles.getByRole("button", { name: "Quarry · Trail 4×4" });
  await expect
    .poll(() => tile.locator("img").evaluate((el: HTMLImageElement) => el.naturalWidth))
    .toBe(1088);
  await tile.click();
  await expect(tile).toHaveAttribute("aria-pressed", "true");
  await expect(preset).toHaveValue("13");
  await tiles.screenshot({ path: info.outputPath("preset-list.png") });
  await expect(page.getByRole("combobox", { name: "Body style", exact: true })).toHaveValue(
    "offroad",
  );
  await page.getByRole("button", { name: "Hide previews" }).click();
  await preset.selectOption("0");
  const firstHex = await hex.inputValue();
  const firstLength = await length.inputValue();

  // Filtering changes the presentation only. Reject a partial colour and
  // commit a mixed-case sRGB triplet with a leading zero in the red channel.
  await group.selectOption("Paint & graphics");
  await expect(length).toHaveCount(0);
  await expect(preset).toHaveValue("0");
  await hex.fill("#00A7");
  await expect(hex).toHaveAttribute("aria-invalid", "true");
  await hex.press("Enter");
  await expect(hex).toHaveValue(firstHex);
  await hex.fill("#00a7Ff");
  await hex.press("Enter");
  await expect(hex).toHaveValue("#00A7FF");
  await expect(paint).toHaveValue("#00a7ff");
  await expect(preset.locator("option:checked")).toHaveText("Custom settings");

  await group.selectOption("Body & proportions");
  await expect(hex).toHaveCount(0);
  await length.press("End");
  await expect(length).toHaveValue("5.8");
  await group.selectOption({ label: "All groups" });
  await expect(page.getByLabel("Body length value")).toHaveValue("5.8");
  await expect(hex).toHaveValue("#00A7FF");
  await rebuild();
  const custom = await capture("perspective", "custom");

  // Restore the actual showroom assignment before comparing levels. Vary
  // only the representation and reselect the identical perspective camera.
  await preset.selectOption("0");
  await expect(hex).toHaveValue(firstHex);
  await expect(length).toHaveValue(firstLength);
  await expect(detail).toHaveValue("near");
  const near = await rebuild();
  const frames = new Map<string, string>();
  for (const view of views) frames.set(view, await capture(view, "near"));
  expect(new Set(frames.values()).size).toBe(views.length);
  expect(frames.get("perspective")).not.toBe(custom);

  await detail.selectOption("mid");
  const mid = await rebuild();
  expect(mid).toBeLessThan(near);
  const medium = await capture("perspective", "mid");
  await detail.selectOption("far");
  const far = await rebuild();
  expect(far).toBeLessThan(mid);
  const distant = await capture("perspective", "far");
  expect(new Set([frames.get("perspective"), medium, distant]).size).toBe(3);

  await page.getByRole("button", { name: "Inspect", exact: true }).click();
  const facts = page.locator(".model-details dl > div");
  await expect(facts.filter({ hasText: "Provider" }).locator("dd")).toHaveText(
    "automobiles:modernCar",
  );
});

test("opens pre-move car links, favorites and settings under the Vehicles key", async ({
  page,
}) => {
  const old = "automobiles/modern-car";
  await page.addInitScript((key) => {
    localStorage.setItem("scenurgy.gallery.favorites.1", JSON.stringify([key]));
  }, old);
  await page.goto("/models.html?model=" + encodeURIComponent(old));
  const favorite = page.getByRole("button", { name: "Favorite Modern car" });
  await expect(favorite).toHaveAttribute("aria-pressed", "true", { timeout: 30_000 });
  await favorite.click();
  await expect(favorite).toHaveAttribute("aria-pressed", "false");
  await favorite.click();
  expect(await page.evaluate(() => localStorage.getItem("scenurgy.gallery.favorites.1"))).toBe(
    JSON.stringify(["vehicles/modern-car"]),
  );

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save settings" }).click();
  const settings = JSON.parse(await readFile(await (await download).path(), "utf8")) as {
    builder: string;
    values: { length: number };
  };
  expect(settings.builder).toBe("vehicles/modern-car");
  settings.builder = old;
  settings.values.length = 5.8;
  await page.getByLabel("Load settings file").setInputFiles({
    name: "before-move.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(settings)),
  });
  await expect(page.getByLabel("Body length value")).toHaveValue("5.8");
});
