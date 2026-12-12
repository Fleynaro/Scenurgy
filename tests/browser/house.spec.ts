import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

const views = ["front", "back", "left", "right", "perspective"] as const;

test("A residential house renders at three levels and exposes its empty rooms on demand", async ({
  page,
}, info) => {
  // Each level uses the same five native camera exports. Separate overhead and
  // perspective sections reveal the floor layout and the actual stair opening.
  test.setTimeout(180_000);
  await page.goto("/models.html");
  await page.getByLabel("Asset pack").selectOption("buildings");
  const path = "/models.html?model=buildings%2Fhouses";
  const house = { name: "Houses", exact: true };
  const card = page.getByRole("link", house);
  await expect(card).toHaveAttribute("href", path);
  await card.click();
  await expect(page).toHaveURL((url) => url.pathname + url.search === path);
  await expect(page.getByRole("heading", house)).toBeVisible({ timeout: 30_000 });

  const canvas = page.getByLabel("3D model");
  const status = page.getByRole("region", { name: "Model preview" }).getByRole("status");
  const preset = page.getByLabel("Preset", { exact: true });
  const group = page.getByLabel("Parameter group");
  const detail = page.getByLabel("Geometry detail");
  const interior = page.getByLabel("Build empty rooms (Near)");
  const cut = page.getByLabel("Cutaway storey value");

  /** @param apply - Submit one manual draft, except on the automatic first load.
   * @returns Triangle count after both the worker and the painted model are current. */
  async function triangles(apply: boolean): Promise<number> {
    if (apply) {
      await expect(status).toHaveText("Draft not applied");
      await page.getByRole("button", { name: "Regenerate", exact: true }).click();
    }
    await expect(status).toContainText("triangles", { timeout: 30_000 });
    await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30_000 });
    const count = Number(await status.getAttribute("data-triangles"));
    expect(count).toBeGreaterThan(0);
    return count;
  }

  /** @param rooms - Materialized rooms independent of the draft.
   * @param level - Numeric LOD reported by the worker. Sections require the near level. */
  async function inspect(rooms: number, level = 0): Promise<void> {
    await page.getByRole("button", { name: "Inspect", exact: true }).click();
    const rows = page.locator(".model-details dl > div");
    /** @param label - Exact inspector term. @returns Its paired value in the current build. */
    const fact = (label: string) =>
      rows.filter({ has: page.getByText(label, { exact: true }) }).locator("dd");
    await expect(fact("Provider")).toHaveText("buildings:houses");
    await expect(fact("LOD")).toHaveText(String(level));
    await expect(fact("Rooms")).toHaveText(String(rooms));
    await expect(fact("Stair treads")).toHaveText(rooms ? /^[1-9]\d*$/u : "0");
    await page.getByRole("button", { name: "Parameters", exact: true }).click();
  }

  /** @param level - Output prefix identifying the displayed representation.
   * @param view - A fixed workbench camera, independent of the building's style or preset.
   * @returns Digest of the exported canvas without controls or captions. */
  async function capture(level: string, view: (typeof views)[number] | "top"): Promise<string> {
    await page.getByLabel("Camera angle").selectOption(view);
    await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30_000 });
    const pending = page.waitForEvent("download");
    await page.getByRole("button", { name: "Save PNG" }).click();
    const name = level + "-" + view + ".png";
    const target = info.outputPath(name);
    await (await pending).saveAs(target);
    await info.attach(name, { path: target, contentType: "image/png" });
    return createHash("sha256")
      .update(await readFile(target))
      .digest("hex");
  }

  await expect(page.getByLabel("Live update")).not.toBeChecked();
  await expect(preset).toHaveValue("0");
  await expect(page.getByLabel("Variation seed value")).toHaveValue("41017");
  await expect(page.getByLabel("Storeys value")).toHaveValue("2");
  await expect(page.getByLabel("Rooms per storey value")).toHaveValue("4");
  await expect(interior).toBeChecked();
  await expect(cut).toHaveValue("0");
  await expect(detail).toHaveValue("near");

  const perspectives = new Set<string>();
  const counts: number[] = [];
  for (const [index, level] of ["near", "mid", "far"].entries()) {
    if (level !== "near") {
      await group.selectOption("Representation");
      await detail.selectOption(level);
    }
    const count = await triangles(level !== "near");
    const previous = counts.at(-1);
    if (previous !== undefined) expect(count).toBeLessThan(previous);
    counts.push(count);
    await inspect(level === "near" ? 8 : 0, index);
    const frames = new Set<string>();
    for (const view of views) {
      const frame = await capture(level, view);
      frames.add(frame);
      if (view === "perspective") perspectives.add(frame);
    }
    expect(frames.size).toBe(views.length);
  }
  expect(perspectives.size).toBe(3);

  // Return to the same detailed shell. The room request survives both coarse
  // levels, and switching it off explicitly must remove the near interior too.
  await group.selectOption("Representation");
  await detail.selectOption("near");
  await group.selectOption("Interior");
  await expect(interior).toBeChecked();
  await interior.uncheck();
  await triangles(true);
  await inspect(0);

  await interior.check();
  expect(await triangles(true)).toBe(counts[0]);
  await inspect(8);
  const roof = await capture("near", "top");
  await group.selectOption("Representation");
  await cut.fill("1");
  await cut.press("Enter");
  await triangles(true);
  await inspect(4);
  expect(await capture("cutaway", "top")).not.toBe(roof);
  expect(perspectives.has(await capture("cutaway", "perspective"))).toBe(false);

  // Select the bottom-right tile so the picker has to address both axes of the sheet.
  // A decoded image and a successful worker build are separate checks: the native
  // selector could still apply the correct preset with all preview images broken.
  const tiles = page.getByRole("group", { name: "Preset previews" });
  await expect(tiles).toHaveCount(0);
  await page.getByRole("button", { name: "Browse 16 presets", exact: true }).click();
  await expect(tiles.getByRole("button")).toHaveCount(16);
  const tile = tiles.getByRole("button", { name: "Vertical living", exact: true });
  const sheet = await tile.locator("img").evaluate(async (image: HTMLImageElement) => {
    await image.decode();
    return { width: image.naturalWidth, height: image.naturalHeight };
  });
  // Four rows of four equal 5:4 images retain that aspect at any export resolution.
  expect(sheet.width / sheet.height).toBeCloseTo(1.25, 3);
  expect(sheet.width % 4).toBe(0);
  expect(sheet.height % 4).toBe(0);
  await tile.click();
  await expect(tile).toHaveAttribute("aria-pressed", "true");
  await expect(preset).toHaveValue("15");
  await tiles.screenshot({ path: info.outputPath("preset-list.png") });
  await page.getByRole("button", { name: "Hide previews" }).click();
  await expect(cut).toHaveValue("0");
  await expect(page.getByLabel("Storeys value")).toHaveValue("8");
  await expect(page.getByLabel("Rooms per storey value")).toHaveValue("5");
  await triangles(true);
  await inspect(40);
  expect(perspectives.has(await capture("vertical", "perspective"))).toBe(false);
});

test("imports the old house bookmark, favorite and settings under Buildings", async ({ page }) => {
  const old = "houses/residential";
  const key = "buildings/houses";
  await page.addInitScript((saved) => {
    localStorage.setItem("scenurgy.gallery.favorites.1", JSON.stringify([saved]));
  }, old);
  await page.goto("/models.html?model=" + encodeURIComponent(old));
  const favorite = page.getByRole("button", { name: "Favorite Houses", exact: true });
  await expect(favorite).toHaveAttribute("aria-pressed", "true", { timeout: 30_000 });
  await favorite.click();
  await expect(favorite).toHaveAttribute("aria-pressed", "false");
  await favorite.click();
  expect(await page.evaluate(() => localStorage.getItem("scenurgy.gallery.favorites.1"))).toBe(
    JSON.stringify([key]),
  );

  // Use the exported schema so that adding a control does not invalidate this rename check.
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save settings" }).click();
  const settings = JSON.parse(await readFile(await (await download).path(), "utf8")) as {
    builder: string;
    values: { floors: number };
  };
  expect(settings.builder).toBe(key);
  settings.builder = old;
  settings.values.floors = 6;
  await page.getByLabel("Load settings file").setInputFiles({
    name: "residential.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(settings)),
  });
  await expect(page.getByLabel("Storeys value")).toHaveValue("6");
});
