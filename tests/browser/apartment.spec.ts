import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

/** Exterior elevations use the same workbench camera stations at every detail level. */
const views = ["front", "back", "left", "right", "perspective"] as const;

test("Apartments exposes three exterior levels, selectable finishes and occupied cutaways", async ({
  page,
}, info) => {
  // Wait on the actual manual worker and renderer barriers before measuring each frame.
  test.setTimeout(180_000);
  await page.goto("/models.html");
  await page.getByLabel("Asset pack").selectOption("buildings");
  const title = { name: "Apartments", exact: true };
  const path = "/models.html?model=buildings%2Fapartments";
  const card = page.getByRole("link", title);
  await expect(card).toHaveAttribute("href", path);
  await card.click();
  await expect(page).toHaveURL((url) => url.pathname + url.search === path);
  await expect(page.getByRole("heading", title)).toBeVisible({ timeout: 30_000 });

  const canvas = page.getByLabel("3D model");
  const status = page.getByRole("region", { name: "Model preview" }).getByRole("status");
  const preset = page.getByLabel("Preset", { exact: true });
  const group = page.getByLabel("Parameter group");
  const interior = page.getByLabel("Build empty rooms (Near)");
  const lift = page.getByLabel("Lift shaft", { exact: true });
  const rooms = page.getByLabel("Rooms per flat value");
  const cut = page.getByLabel("Cutaway storey value");
  const camera = page.getByLabel("Camera angle");
  /** @param name - Exact button name. @returns The matching live workbench control. */
  const button = (name: string) => page.getByRole("button", { name, exact: true });

  /** @param apply - Skip submission on automatic first load.
   * @returns Installed triangle count after the pending draft has been consumed. */
  async function triangles(apply = true): Promise<number> {
    if (apply) {
      await expect(status).toHaveText("Draft not applied");
      await button("Regenerate").click();
    }
    await expect(status).toContainText("triangles", { timeout: 30_000 });
    await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30_000 });
    const count = Number(await status.getAttribute("data-triangles"));
    expect(count).toBeGreaterThan(0);
    return count;
  }

  /** @param level - Render level, independent of the storey number.
   * @param flats - Units retained by the current representation.
   * @param roomCount - Number of separate, unfurnished rooms in those units.
   * @param treads - Individual steps, excluding the turn platforms.
   * @param landings - Lift doors counted once per shaft and retained storey.
   * @param section - Highest retained storey for an open view, otherwise the full exterior. */
  async function inspect(
    level: number,
    flats = 0,
    roomCount = 0,
    treads = 0,
    landings = 0,
    section: number | string = "Whole building",
  ): Promise<void> {
    await button("Inspect").click();
    const rows = page.locator(".model-details dl > div");
    const expected = {
      Provider: "buildings:apartments",
      LOD: level,
      Sections: 2,
      Apartments: flats,
      Rooms: roomCount,
      "Stair treads": treads,
      "Lift landings": landings,
      Section: section,
    };
    for (const [key, value] of Object.entries(expected)) {
      const row = rows.filter({ has: page.getByText(key, { exact: true }) });
      await expect(row.locator("dd")).toHaveText(String(value));
    }
    await button("Parameters").click();
  }

  /** @param prefix - Fixture name in the report.
   * @param view - Native camera preset. @returns Hash of the downloaded, UI-free canvas. */
  async function capture(prefix: string, view: (typeof views)[number] | "top"): Promise<string> {
    await camera.selectOption(view);
    await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30_000 });
    const next = page.waitForEvent("download");
    await button("Save PNG").click();
    const name = prefix + "-" + view + ".png";
    const file = info.outputPath(name);
    await (await next).saveAs(file);
    await info.attach(name, { path: file, contentType: "image/png" });
    return createHash("sha256")
      .update(await readFile(file))
      .digest("hex");
  }

  await expect(page.getByLabel("Live update")).not.toBeChecked();
  await expect(preset.locator("option:checked")).toHaveText("Amber Avenue");
  await expect(page.getByLabel("Variation seed value")).toHaveValue("8317");
  await expect(interior).not.toBeChecked();
  await expect(rooms).toHaveCount(0);
  const perspectives = new Set<string>();
  let previous = Infinity;
  for (const [level, detail] of ["near", "mid", "far"].entries()) {
    if (level > 0) {
      await group.selectOption("Representation");
      await page.getByLabel("Geometry detail").selectOption(detail);
    }
    const count = await triangles(level > 0);
    expect(count).toBeLessThan(previous);
    previous = count;
    await inspect(level);
    const frames = new Set<string>();
    for (const view of views) {
      const digest = await capture("amber-" + detail, view);
      frames.add(digest);
      if (view === "perspective") perspectives.add(digest);
    }
    expect(frames.size).toBe(views.length);
  }
  expect(perspectives.size).toBe(3);

  // Select the occupied walk-up using its decoded atlas image. Restoring a preset
  // resets the previous exterior's Far selection and variation seed in one edit.
  await button("Browse 36 presets").click();
  const tiles = page.getByRole("group", { name: "Preset previews" });
  await expect(tiles.getByRole("button")).toHaveCount(36);
  const tile = tiles.getByRole("button", { name: "Green balconies", exact: true });
  const loaded = await tile.locator("img").evaluate(async (image: HTMLImageElement) => {
    await image.decode();
    return image.naturalWidth > 0 && image.naturalHeight > 0;
  });
  expect(loaded).toBe(true);
  await tile.click();
  await expect(tile).toHaveAttribute("aria-pressed", "true");
  await expect(preset).toHaveValue("1");
  await tiles.screenshot({ path: info.outputPath("apartment-picker.png") });
  await button("Hide previews").click();
  await expect(page.getByLabel("Geometry detail")).toHaveValue("near");
  await expect(page.getByLabel("Variation seed value")).toHaveValue("15244");
  await expect(interior).toBeChecked();
  await expect(lift).not.toBeChecked();
  const whole = await triangles();
  // Two sections × five levels × three flats. Eight floor transitions have
  // fourteen actual treads each at this preset's 2.8 m storey spacing.
  await inspect(0, 30, 30, 112);
  const roof = await capture("green", "top");

  // Native picking selects a finish batch in this workbench. The detailed
  // triangle-to-occurrence mapping is tested independently at the provider.
  await canvas.click();
  const hit = page.locator(".part-info");
  await expect(hit).toContainText(/buildings:finish\.\w+/u);
  await button("Isolate").click();
  await expect(button("Isolate")).toHaveAttribute("aria-pressed", "true");
  await hit.getByRole("button", { name: "Clear", exact: true }).click();
  await expect(hit).toHaveCount(0);
  await button("Parameters").click();

  await group.selectOption("Representation");
  await cut.fill("1");
  await cut.press("Enter");
  expect(await triangles()).toBeLessThan(whole);
  await inspect(0, 6, 6, 28, 0, 1);
  const open = await capture("green-cut", "top");
  expect(open).not.toBe(roof);

  // Change the room plan and shaft independently of the number of flats.
  await group.selectOption("Interior");
  await rooms.fill("2");
  await rooms.press("Enter");
  await lift.check();
  const customized = await triangles();
  await inspect(0, 6, 12, 28, 2, 1);
  expect(await capture("lift-cut", "top")).not.toBe(open);
  await capture("lift-cut", "perspective");

  // The saved section number remains in the draft even while an exterior-only
  // request suppresses every room and temporarily reveals the whole building.
  await interior.uncheck();
  await expect(lift).toHaveCount(0);
  await triangles();
  await inspect(0);
  await interior.check();
  await expect(rooms).toHaveValue("2");
  await expect(lift).toBeChecked();
  await expect(cut).toHaveValue("1");
  expect(await triangles()).toBe(customized);
  await inspect(0, 6, 12, 28, 2, 1);
  await page.getByRole("link", { name: "Back to models" }).click();
  await expect(canvas).toHaveCount(0);
});
