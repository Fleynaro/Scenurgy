import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

const path = "/models.html?model=buildings%2Findustrial";
const views = ["front", "back", "left", "right", "bottom", "top", "perspective"] as const;

/** @param page - Installed gallery workbench.
 * @param apply - Submit a pending manual edit. Initial loads and validated prompts
 * trigger builds on their own.
 * @returns Actual triangle count after both the worker and the renderer are ready. */
async function triangles(page: Page, apply = false) {
  const status = page.getByRole("region", { name: "Model preview" }).getByRole("status");
  if (apply) {
    await expect(status).toHaveText("Draft not applied");
    await page.getByRole("button", { name: "Regenerate", exact: true }).click();
  }
  await expect(status).toContainText("triangles", { timeout: 30_000 });
  await expect(page.getByLabel("3D model")).toHaveAttribute("data-ready", "true", {
    timeout: 30_000,
  });
  const count = Number(await status.getAttribute("data-triangles"));
  expect(count).toBeGreaterThan(0);
  return count;
}

/** @param page - Live gallery.
 * @param expected - Inspector readings from the mounted worker result, independent
 * of the values in the draft. Return to the parameter tab after checking every row. */
async function inspect(page: Page, expected: Record<string, string | RegExp>) {
  await page.getByRole("button", { name: "Inspect", exact: true }).click();
  const rows = page.locator(".model-details dl > div");
  for (const [label, value] of Object.entries({ Provider: "buildings:industrial", ...expected })) {
    const row = rows.filter({ has: page.getByText(label, { exact: true }) });
    await expect(row.locator("dd")).toHaveText(value);
  }
  await page.getByRole("button", { name: "Parameters", exact: true }).click();
}

test("Industrial shows seven views per level, material picks and the fitted working floor", async ({
  page,
}, info) => {
  test.setTimeout(180_000);
  await page.goto("/models.html");
  await page.getByLabel("Asset pack").selectOption("buildings");
  const title = { name: "Industrial", exact: true };
  const card = page.getByRole("link", title);
  await expect(card).toHaveAttribute("href", path);
  await card.click();
  await expect(page).toHaveURL((url) => url.pathname + url.search === path);
  await expect(page.getByRole("heading", title)).toBeVisible({ timeout: 30_000 });

  const canvas = page.getByLabel("3D model");
  const group = page.getByLabel("Parameter group");
  const detail = page.getByLabel("Geometry detail");
  const interior = page.getByLabel("Build occupied layout (Near)");
  const lift = page.getByLabel("Freight shaft between floors");
  const cut = page.getByLabel("Cutaway storey value");
  const preset = page.getByLabel("Preset", { exact: true });
  /** @param name - Exact button title. @returns The named workbench action. */
  const button = (name: string) => page.getByRole("button", { name, exact: true });

  /** @param name - Fixture and representation.
   * @param view - Native fixed camera.
   * @returns SHA-256 of the actual UI-free PNG, retained for visual review. */
  async function capture(name: string, view: (typeof views)[number]) {
    await page.getByLabel("Camera angle").selectOption(view);
    await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30_000 });
    const next = page.waitForEvent("download");
    await button("Save PNG").click();
    const filename = name + "-" + view + ".png";
    const target = info.outputPath(filename);
    await (await next).saveAs(target);
    await info.attach(filename, { path: target, contentType: "image/png" });
    return createHash("sha256")
      .update(await readFile(target))
      .digest("hex");
  }

  await expect(page.getByLabel("Live update")).not.toBeChecked();
  await expect(preset.locator("option:checked")).toHaveText("Copper Junction");
  await expect(page.getByLabel("Variation seed value")).toHaveValue("1871");
  await expect(page.getByLabel("Full storeys value", { exact: true })).toHaveValue("2");
  await expect(interior).toBeChecked();
  await expect(cut).toHaveValue("0");
  const perspectives = new Set<string>();
  const counts: number[] = [];
  let top = "";
  for (const [level, lod] of ["near", "mid", "far"].entries()) {
    if (level) {
      await group.selectOption("Representation");
      await detail.selectOption(lod);
    }
    const count = await triangles(page, level > 0);
    expect(count).toBeLessThan(counts.at(-1) ?? Infinity);
    counts.push(count);
    await inspect(page, {
      LOD: String(level),
      Storeys: "2",
      Section: "Whole building",
      Use: "foundry",
      Halls: "1",
      Chimneys: "2",
      Rooms: level ? "0" : "4",
      "Lift landings": level ? "0" : "2",
      "Stair treads": level ? "0" : "60",
    });
    const frames = new Set<string>();
    for (const view of views) {
      const image = await capture("works-" + lod, view);
      frames.add(image);
      if (view === "perspective") perspectives.add(image);
      if (!level && view === "top") top = image;
    }
    expect(frames.size).toBe(views.length);
  }
  expect(perspectives.size).toBe(3);

  // A service-floor view retains the stair and lift landing but removes
  // upper floors, roof and yard. The Near request survives the LOD changes.
  await group.selectOption("Representation");
  await detail.selectOption("near");
  await cut.fill("1");
  await cut.press("Enter");
  const section = await triangles(page, true);
  expect(section).toBeLessThan(counts[0] ?? 0);
  await inspect(page, { LOD: "0", Section: "1", Chimneys: "0", Rooms: "2", "Lift landings": "1" });
  const open = await capture("workshop-cut", "top");
  expect(open).not.toBe(top);
  await capture("workshop-cut", "perspective");

  // Pick an actual visible surface and isolate its batch. A finish selection
  // changes only the inspector, never the mounted provider or saved draft.
  await page.getByLabel("Camera angle").selectOption("top");
  await expect(canvas).toHaveAttribute("data-ready", "true");
  await canvas.click();
  const hit = page.locator(".part-info");
  await expect(hit).toContainText(/buildings:finish\.\w+/u);
  await button("Isolate").click();
  await expect(button("Isolate")).toHaveAttribute("aria-pressed", "true");
  await hit.getByRole("button", { name: "Clear", exact: true }).click();
  await expect(hit).toHaveCount(0);
  await button("Parameters").click();

  await group.selectOption("Interior");
  await lift.uncheck();
  const stairsOnly = await triangles(page, true);
  expect(stairsOnly).toBeLessThan(section);
  await inspect(page, { Section: "1", "Lift landings": "0", "Stair treads": /^[1-9]\d*$/u });
  expect(await capture("stairs-only", "top")).not.toBe(open);
  await interior.uncheck();
  await expect(lift).toHaveCount(0);
  await triangles(page, true);
  // Only the independent exterior access stair remains on the bare shell.
  await inspect(page, { Section: "Whole building", Rooms: "0", "Stair treads": "22" });
  await interior.check();
  await expect(lift).not.toBeChecked();
  await expect(cut).toHaveValue("1");
  expect(await triangles(page, true)).toBe(stairsOnly);
  // Exercise the final row and column of the thumbnail atlas, then build
  // that preset through the same worker as the original two-storey foundry.
  await button("Browse 36 presets").click();
  const sheet = page.getByRole("group", { name: "Preset previews" });
  await expect(sheet.getByRole("button")).toHaveCount(36);
  const tile = sheet.getByRole("button", { name: "Abyssal Exchange", exact: true });
  const loaded = await tile.locator("img").evaluate(async (image: HTMLImageElement) => {
    await image.decode();
    return image.naturalWidth > 0 && image.naturalHeight > 0;
  });
  expect(loaded).toBe(true);
  await tile.click();
  await expect(tile).toHaveAttribute("aria-pressed", "true");
  await expect(preset).toHaveValue("35");
  await sheet.screenshot({ path: info.outputPath("works-picker.png") });
  await button("Hide previews").click();
  await group.selectOption("Representation");
  await expect(cut).toHaveValue("0");
  await expect(page.getByLabel("Variation seed value")).toHaveValue("989");
  await triangles(page, true);
  await inspect(page, { Use: "power", Silos: "3", Mezzanines: "1", Section: "Whole building" });
  expect(perspectives.has(await capture("pressure-hall", "perspective"))).toBe(false);
  await page.getByRole("link", { name: "Back to models" }).click();
  await expect(canvas).toHaveCount(0);
});

test("Industrial accepts a roof and storage prompt as one checked edit and rejects invalid pins", async ({
  page,
}) => {
  // Only the untrusted text service is scripted. The client projects its
  // installed schema and the real gallery worker regenerates the building.
  let request: unknown;
  let reply: Record<string, number | string> = { roof: "barrel", silos: 3, stacks: 0 };
  await page.route("**/api/director/translate", async (route) => {
    if (route.request().method() === "HEAD")
      return route.fulfill({ status: 204, headers: { "x-scenurgy-translation": "1" } });
    request = route.request().postDataJSON();
    await route.fulfill({ status: 200, json: { kind: "patch", values: reply } });
  });
  await page.goto(path);
  const initial = await triangles(page);
  const input = page.getByRole("textbox", { name: "Model prompt" });
  const status = page.getByRole("status", { name: "Model prompt status" });
  const prompt = "Сделай арочную крышу, три силоса и убери все дымовые трубы.";
  await input.fill(prompt);
  await input.press("Control+Enter");
  await expect(status).toHaveText("Updated 3 parameters.");
  expect(request).toMatchObject({
    kind: "model",
    builder: "buildings/industrial",
    prompt,
    parameters: {
      roof: { options: { barrel: "Barrel" } },
      silos: { range: [0, 10, 1] },
      stacks: { range: [0, 6, 1] },
      interior: { value: true },
    },
  });
  const changed = await triangles(page);
  expect(changed).not.toBe(initial);
  await inspect(page, { LOD: "0", Silos: "3", Chimneys: "0" });
  const roof = page.getByLabel("Roof section");
  await expect(roof).toHaveValue("barrel");
  reply = { silos: 11, roof: "flat" };
  await input.fill("Use eleven silos and a flat roof.");
  await input.press("Control+Enter");
  await expect(status).toContainText("Parameter request rejected");
  await expect(roof).toHaveValue("barrel");
  expect(await triangles(page)).toBe(changed);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByLabel("Preset", { exact: true })).toHaveValue("0");
  expect(await triangles(page, true)).toBe(initial);
});
