import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

test("Commercial opens the rendered catalogue, changes LOD and cuts an occupied arcade", async ({
  page,
}, info) => {
  test.setTimeout(240_000);
  await page.goto("/models.html");
  await page.getByLabel("Asset pack").selectOption("buildings");
  const title = { name: "Commercial", exact: true };
  const card = page.getByRole("link", title);
  await expect(card).toHaveAttribute("href", "/models.html?model=buildings%2Fcommercial");
  await card.click();
  await expect(page.getByRole("heading", title)).toBeVisible({ timeout: 30_000 });
  const canvas = page.getByLabel("3D model");
  const status = page.getByRole("region", { name: "Model preview" }).getByRole("status");
  const group = page.getByLabel("Parameter group");
  const interior = page.getByLabel("Build empty interiors (Near)");
  const detail = page.getByLabel("Geometry detail");
  const camera = page.getByLabel("Camera angle");
  const button = (name: string) => page.getByRole("button", { name, exact: true });

  /** @param submit - Initial load is automatic. Every later draft needs explicit acceptance.
   * @returns The triangle count installed by the real gallery worker. */
  async function render(submit = true): Promise<number> {
    if (submit) {
      await expect(status).toHaveText("Draft not applied");
      await button("Regenerate").click();
    }
    await expect(status).toContainText("triangles", { timeout: 40_000 });
    await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30_000 });
    const count = Number(await status.getAttribute("data-triangles"));
    expect(count).toBeGreaterThan(0);
    return count;
  }

  /** @param name - File stem to identify the chosen level in the test report.
   * @param view - Named camera position. @returns A digest for detecting stale frames. */
  async function capture(name: string, view: string): Promise<string> {
    await camera.selectOption(view);
    await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30_000 });
    const next = page.waitForEvent("download");
    await button("Save PNG").click();
    const file = info.outputPath(name + "-" + view + ".png");
    await (await next).saveAs(file);
    await info.attach(name + " " + view, { path: file, contentType: "image/png" });
    return createHash("sha256")
      .update(await readFile(file))
      .digest("hex");
  }

  /** @param facts - Expected projection of the current survey in the inspector. */
  async function inspect(facts: Record<string, string | number>): Promise<void> {
    await button("Inspect").click();
    const rows = page.locator(".model-details dl > div");
    for (const [key, value] of Object.entries({ Provider: "buildings:commercial", ...facts })) {
      const row = rows.filter({ has: page.getByText(key, { exact: true }) });
      await expect(row.locator("dd")).toHaveText(String(value));
    }
    await button("Parameters").click();
  }

  await expect(page.getByLabel("Variation seed value")).toHaveValue("3127");
  await expect(interior).not.toBeChecked();
  await group.selectOption("Representation");
  const perspectives = new Set<string>();
  let previous = Infinity;
  for (const [index, level] of ["near", "mid", "far"].entries()) {
    if (index) await detail.selectOption(level);
    const count = await render(index > 0);
    expect(count).toBeLessThan(previous);
    previous = count;
    await inspect({ LOD: index, Storeys: 26, Rooms: 0 });
    const views = new Set<string>();
    for (const angle of ["perspective", "front", "right", "back", "left", "top"]) {
      const digest = await capture("helix-" + level, angle);
      views.add(digest);
      if (angle === "perspective") perspectives.add(digest);
    }
    // Opposite elevations of a symmetric envelope may legitimately coincide.
    expect(views.size).toBeGreaterThanOrEqual(4);
  }
  expect(perspectives.size).toBe(3);

  await button("Browse 36 presets").click();
  const tiles = page.getByRole("group", { name: "Preset previews" });
  await expect(tiles.getByRole("button")).toHaveCount(36);
  const tile = tiles.getByRole("button", { name: "Lantern Arcade", exact: true });
  const size = await tile.locator("img").evaluate(async (img: HTMLImageElement) => {
    await img.decode();
    return [img.naturalWidth, img.naturalHeight];
  });
  expect(size).toEqual([1680, 1344]);
  await tile.click();
  await expect(tile).toHaveAttribute("aria-pressed", "true");
  await button("Hide previews").click();
  await expect(detail).toHaveValue("near");
  await expect(page.getByLabel("Variation seed value")).toHaveValue("4591");
  const cut = page.getByLabel("Cutaway storey value");
  await cut.fill("2");
  await cut.press("Enter");
  await render();
  await inspect({ Section: 2, Rooms: 12, "Atrium levels": 2, "Lift landings": 2 });
  await capture("arcade-cut", "perspective");
  await capture("arcade-cut", "top");

  // Keep the requested cut value. Disabling the interior must close the roof,
  // clear all room geometry and remove the controls for the unused layout.
  await group.selectOption("Interior");
  await expect(interior).toBeChecked();
  await interior.uncheck();
  await expect(page.getByLabel("Rooms per bank value")).toHaveCount(0);
  await render();
  await inspect({ Section: "Whole building", Rooms: 0, "Atrium levels": 0, "Lift landings": 0 });
});
