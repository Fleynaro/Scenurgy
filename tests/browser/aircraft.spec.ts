import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

test("aircraft previews retain hidden tail controls and export a canard conversion at three levels", async ({
  page,
}, info) => {
  test.setTimeout(300_000);
  page.setDefaultTimeout(15_000);
  await page.goto("/models.html?model=vehicles%2Fcivil-aircraft");
  const canvas = page.getByLabel("3D model");
  const status = page.getByRole("region", { name: "Model preview" }).getByRole("status");
  const preset = page.getByLabel("Preset", { exact: true });
  const detail = page.getByLabel("Geometry detail");
  const tail = page.getByRole("combobox", { name: "Arrangement", exact: true });
  const angle = page.getByLabel("V angle above horizontal value", { exact: true });
  const canards = page.getByRole("checkbox", { name: "Canards", exact: true });
  const incidence = page.getByLabel("Canard incidence value", { exact: true });

  /** @returns Real triangle count after worker completion and native upload. */
  async function triangles() {
    await expect(status).toContainText("triangles", { timeout: 30_000 });
    await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30_000 });
    const count = Number(await status.getAttribute("data-triangles"));
    expect(count).toBeGreaterThan(0);
    return count;
  }

  /** @returns Newly committed count. Manual builds keep a delayed live
   * update from replacing the aircraft between two camera exports. */
  async function rebuild() {
    await expect(status).toHaveText("Draft not applied");
    await page.getByRole("button", { name: "Regenerate", exact: true }).click();
    return triangles();
  }

  await triangles();
  await page.getByLabel("Live update").uncheck();
  await expect(preset.locator("option")).toHaveCount(48);
  await expect(preset).toHaveValue("0");
  await page.getByRole("button", { name: "Browse 48 presets" }).click();
  const tiles = page.getByRole("group", { name: "Preset previews" }).getByRole("button");
  await expect(tiles).toHaveCount(48);
  // Exercise the final row and column of the six-by-eight preview sheet.
  const last = tiles.last();
  await expect
    .poll(() =>
      last.locator("img").evaluate((el: HTMLImageElement) => [el.naturalWidth, el.naturalHeight]),
    )
    .toEqual([1800, 1440]);
  await last.click();
  await expect(last).toHaveAttribute("aria-pressed", "true");
  await expect(preset).toHaveValue("47");
  await page.getByRole("button", { name: "Hide previews" }).click();
  await preset.selectOption("0");
  await expect(page.getByLabel("Body length value", { exact: true })).toHaveValue("38");
  await expect(page.getByLabel("Power plants value", { exact: true })).toHaveValue("2");

  // A change in arrangement hides the V angle but retains its stored value.
  await expect(angle).toHaveCount(0);
  await tail.selectOption("vee");
  await angle.fill("51");
  await angle.press("Enter");
  await tail.selectOption("tee");
  await expect(angle).toHaveCount(0);
  await tail.selectOption("vee");
  await expect(angle).toHaveValue("51");
  await tail.selectOption("tee");
  await expect(incidence).toHaveCount(0);
  await canards.check();
  await incidence.fill("6");
  await incidence.press("Enter");
  const flap = page.getByLabel("Flap deflection value", { exact: true });
  await flap.fill("30");
  await flap.press("Enter");
  await expect(preset.locator("option:checked")).toHaveText("Custom settings");

  const frames = new Set<string>();
  let previous = Infinity;
  for (const level of ["near", "mid", "far"]) {
    if (level !== "near") await detail.selectOption(level);
    await expect(detail).toHaveValue(level);
    const count = await rebuild();
    expect(count).toBeLessThan(previous);
    previous = count;
    await expect(tail).toHaveValue("tee");
    await expect(incidence).toHaveValue("6");
    await expect(flap).toHaveValue("30");
    for (const view of ["perspective", "front", "back", "left", "right", "top", "bottom"]) {
      await page.getByLabel("Camera angle").selectOption(view);
      await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30_000 });
      const pending = page.waitForEvent("download", { timeout: 45_000 });
      await page.getByRole("button", { name: "Save PNG" }).click();
      const file = "canard-" + level + "-" + view + ".png",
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
  ).toHaveText("aircraft:civilAircraft");
});
