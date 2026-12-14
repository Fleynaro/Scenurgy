import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

test("freight previews swap equipment and articulate two trailers in the real worker", async ({
  page,
}, info) => {
  test.setTimeout(180_000);
  page.setDefaultTimeout(15_000);
  await page.goto("/models.html?model=vehicles%2Fmodular-truck");
  const canvas = page.getByLabel("3D model");
  const status = page.getByRole("region", { name: "Model preview" }).getByRole("status");
  const preset = page.getByLabel("Preset", { exact: true });
  const detail = page.getByLabel("Geometry detail");
  const profile = page.getByRole("combobox", { name: "Tank section", exact: true });
  const body = page.getByRole("combobox", { name: "Truck body", exact: true });
  const child = page.getByRole("combobox", { name: "Second body", exact: true });

  /** @returns Geometry size after both worker completion and native upload. */
  async function size() {
    await expect(status).toContainText("triangles", { timeout: 30_000 });
    await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30_000 });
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
  await size();
  await page.getByLabel("Live update").uncheck();
  await expect(preset.locator("option")).toHaveCount(48);
  await expect(child).toHaveCount(0);
  await expect(profile).toHaveCount(0);
  await page.getByRole("button", { name: "Browse 48 presets" }).click();
  const tiles = page.getByRole("group", { name: "Preset previews" });
  await expect(tiles.getByRole("button")).toHaveCount(48);
  const milk = tiles.getByRole("button", { name: "Creamery · Milk tanker" });
  await expect
    .poll(() =>
      milk.locator("img").evaluate((el: HTMLImageElement) => [el.naturalWidth, el.naturalHeight]),
    )
    .toEqual([1800, 1440]);
  await milk.click();
  await expect(milk).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Hide previews" }).click();
  // A dormant tank choice survives swapping the whole rear module.
  await profile.selectOption("oval");
  await body.selectOption("carrier");
  await expect(profile).toHaveCount(0);
  await page.getByLabel("Upper transport deck").uncheck();
  await expect(page.getByRole("slider", { name: "Uprights per side", exact: true })).toHaveCount(0);
  await body.selectOption("tanker");
  await expect(profile).toHaveValue("oval");
  const rigid = await rebuild();
  await preset.selectOption({ label: "Jetty · Containers" });
  await expect(profile).toHaveCount(0);
  await expect(child).toHaveValue("container");
  await expect(page.getByRole("combobox", { name: "Truck cargo", exact: true })).toHaveCount(0);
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
      await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30_000 });
      const pending = page.waitForEvent("download");
      await page.getByRole("button", { name: "Save PNG" }).click();
      const file = "jetty-" + lod + "-" + view + ".png",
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
  ).toHaveText("trucks:modularTruck");
});
