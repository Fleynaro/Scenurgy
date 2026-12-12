import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

test("ships expose all editable presets, preserve the room draft and export three detail levels", async ({
  page,
}, info) => {
  test.setTimeout(220_000);
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  await page.goto("/models.html?model=vehicles%2Fprocedural-ships");
  const canvas = page.getByLabel("3D model"),
    status = page.getByRole("region", { name: "Model preview" }).getByRole("status"),
    preset = page.getByLabel("Preset", { exact: true }),
    interior = page.getByLabel("Generate empty interior", { exact: true }),
    width = page.getByLabel("Door clear width value", { exact: true }),
    detail = page.getByLabel("Geometry detail");
  /** @returns Uploaded indexed triangle count, never the uncommitted draft. */
  async function uploaded() {
    await expect(status).toContainText("triangles", { timeout: 45_000 });
    await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 45_000 });
    const count = Number(await status.getAttribute("data-triangles"));
    expect(count).toBeGreaterThan(0);
    return count;
  }
  /** @returns Count after committing a manual change. */
  async function apply() {
    await expect(status).toHaveText("Draft not applied");
    await page.getByRole("button", { name: "Regenerate", exact: true }).click();
    return uploaded();
  }
  await uploaded();
  await page.getByLabel("Live update").uncheck();
  await expect(preset.locator("option")).toHaveCount(48);
  await page.getByRole("button", { name: "Browse 48 presets" }).click();
  const tiles = page.getByRole("group", { name: "Preset previews" }).getByRole("button");
  await expect(tiles).toHaveCount(48);
  const last = tiles.last();
  await expect
    .poll(() =>
      last.locator("img").evaluate((im: HTMLImageElement) => [im.naturalWidth, im.naturalHeight]),
    )
    .toEqual([1920, 1440]);
  await last.click();
  await expect(preset).toHaveValue("47");
  await page.getByRole("button", { name: "Hide previews" }).click();
  await preset.selectOption("3");
  await expect(interior).toBeChecked();
  await width.fill("1.45");
  await width.press("Enter");
  await interior.uncheck();
  await expect(width).toHaveCount(0);
  const closed = await apply();
  await interior.check();
  await expect(width).toHaveValue("1.45");
  const frames = new Set<string>();
  let previous = Infinity;
  for (const lod of ["near", "mid", "far"]) {
    if (lod !== "near") await detail.selectOption(lod);
    const n = await apply();
    expect(n).toBeLessThan(previous);
    if (lod === "near") expect(n).not.toBe(closed);
    previous = n;
    for (const side of ["perspective", "front", "back", "left", "right"]) {
      await page.getByLabel("Camera angle").selectOption(side);
      await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30_000 });
      const pending = page.waitForEvent("download", { timeout: 30_000 });
      await page.getByRole("button", { name: "Save PNG" }).click();
      const name = "barque-" + lod + "-" + side + ".png",
        path = info.outputPath(name);
      await (await pending).saveAs(path);
      await info.attach(name, { path, contentType: "image/png" });
      frames.add(
        createHash("sha256")
          .update(await readFile(path))
          .digest("hex"),
      );
    }
  }
  expect(frames.size).toBe(15);
  await page.getByRole("button", { name: "Inspect", exact: true }).click();
  await expect(
    page.locator(".model-details dl > div").filter({ hasText: "Provider" }).locator("dd"),
  ).toHaveText("ships:watercraft");
});
