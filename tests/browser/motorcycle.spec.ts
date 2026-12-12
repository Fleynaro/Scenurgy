import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

test("motorcycle previews retain interchangeable power, wheels and sidecar in the worker", async ({
  page,
}, info) => {
  test.setTimeout(300_000);
  page.setDefaultTimeout(30_000);
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  await page.goto("/models.html?model=vehicles%2Fmotorcycle");
  const canvas = page.getByLabel("3D model");
  const status = page.getByRole("region", { name: "Model preview" }).getByRole("status");
  const preset = page.getByLabel("Preset", { exact: true });
  const detail = page.getByLabel("Geometry detail");

  const engine = page.getByRole("combobox", { name: "Power unit", exact: true });
  const silencer = page.getByRole("combobox", { name: "Silencer routing", exact: true });
  const cooling = page.getByRole("slider", { name: "Battery cooling channels", exact: true });
  /** @returns Geometry size after both worker completion and native upload. */
  async function size() {
    await expect(status).toContainText("triangles", { timeout: 60_000 });
    await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 60_000 });
    const n = Number(await status.getAttribute("data-triangles"));
    expect(n).toBeGreaterThan(0);
    return n;
  }
  /** @returns Number of real triangles in the newly applied draft. */
  async function rebuild() {
    await expect(status).toHaveText("Draft not applied");
    await page.getByRole("button", { name: "Regenerate", exact: true }).click();
    return size();
  }
  const single = await size();
  await page.getByLabel("Live update").uncheck();
  await expect(preset.locator("option")).toHaveCount(48);
  await expect(cooling).toHaveCount(0);
  await page.getByRole("button", { name: "Browse 48 presets" }).click();
  const tiles = page.getByRole("group", { name: "Preset previews" });
  await expect(tiles.getByRole("button")).toHaveCount(48);
  const tile = tiles.getByRole("button", { name: "Pioneer · Sidecar" });
  await expect
    .poll(() =>
      tile.locator("img").evaluate((el: HTMLImageElement) => [el.naturalWidth, el.naturalHeight]),
    )
    .toEqual([1800, 1440]);
  await tile.click();
  await expect(tile).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Hide previews" }).click();

  // Electrify a passenger outfit without losing either the side pod or the
  // exhaust choice. A hidden control is not an instruction to delete it.
  const initial = await silencer.inputValue();
  await engine.selectOption("electric");
  await expect(silencer).toHaveCount(0);
  await cooling.press("ArrowRight");
  const ribs = await cooling.inputValue();
  await engine.selectOption("vee");
  await expect(silencer).toHaveValue(initial);
  await engine.selectOption("electric");
  await expect(cooling).toHaveValue(ribs);
  await expect(page.getByRole("combobox", { name: "Outrigger", exact: true })).toHaveValue("right");
  const near = await rebuild();
  expect(near).not.toBe(single);
  const frames = new Set<string>();
  let last = near;
  for (const lod of ["near", "mid", "far"]) {
    if (lod !== "near") {
      await detail.selectOption(lod);
      const count = await rebuild();
      expect(count).toBeLessThan(last);
      last = count;
    }
    for (const view of ["perspective", "front", "back", "left", "right", "top", "bottom"]) {
      await page.getByLabel("Camera angle").selectOption(view);
      await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 60_000 });
      const pending = page.waitForEvent("download");
      await page.getByRole("button", { name: "Save PNG" }).click();
      const file = "outfit-" + lod + "-" + view + ".png",
        path = info.outputPath(file);
      await (await pending).saveAs(path);
      await info.attach(file, { path, contentType: "image/png" });
      frames.add(
        createHash("sha256")
          .update(await readFile(path))
          .digest("hex"),
      );
    }
  }
  expect(frames.size).toBe(21);
  await page.getByRole("button", { name: "Inspect", exact: true }).click();
  await expect(
    page.locator(".model-details dl > div").filter({ hasText: "Provider" }).locator("dd"),
  ).toHaveText("motorcycles:modularMotorcycle");
});
