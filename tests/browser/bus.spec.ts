import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

test("bus previews articulate three sections in the real worker", async ({ page }, info) => {
  test.setTimeout(300_000);
  page.setDefaultTimeout(30_000);
  await page.goto("/models.html?model=vehicles%2Fpassenger-bus");
  const canvas = page.getByLabel("3D model");
  const status = page.getByRole("region", { name: "Model preview" }).getByRole("status");
  const preset = page.getByLabel("Preset", { exact: true });
  const detail = page.getByLabel("Geometry detail");

  const count = page.getByRole("slider", { name: "Section count", exact: true });
  const second = page.getByRole("slider", { name: "Second yaw", exact: true });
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
  const rigid = await size();
  await page.getByLabel("Live update").uncheck();
  await expect(preset.locator("option")).toHaveCount(48);
  await expect(second).toHaveCount(0);
  await page.getByRole("button", { name: "Browse 48 presets" }).click();
  const tiles = page.getByRole("group", { name: "Preset previews" });
  await expect(tiles.getByRole("button")).toHaveCount(48);
  const bend = tiles.getByRole("button", { name: "Crossrail · Bi-articulated" });
  await expect
    .poll(() =>
      bend.locator("img").evaluate((el: HTMLImageElement) => [el.naturalWidth, el.naturalHeight]),
    )
    .toEqual([1800, 1440]);
  await bend.click();
  await expect(bend).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Hide previews" }).click();

  // Remove and reattach the trailing unit. A temporarily hidden joint
  // keeps its signed bend. Regenerating at the end exercises the worker.
  await expect(count).toHaveValue("3");
  await expect(second).toHaveValue("-25");
  await count.press("ArrowLeft");
  await expect(second).toHaveCount(0);
  await count.press("ArrowRight");
  await expect(second).toHaveValue("-25");
  await second.press("ArrowRight");
  await expect(second).toHaveValue("-24");
  const near = await rebuild();
  expect(near).toBeGreaterThan(rigid);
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
      const file = "crossrail-" + lod + "-" + view + ".png",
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
  ).toHaveText("buses:passengerBus");
});
