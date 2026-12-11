import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect } from "@playwright/test";
import type { Page, TestInfo } from "@playwright/test";

const views = ["perspective", "front", "back", "left", "right", "top", "bottom"] as const;
type View = (typeof views)[number];

/** @param page - Live Chromium workbench. @param info - This run's artifact directory.
 * @param id - Gallery slug within the Star Wars pack. @param name - Accessible model name.
 * @returns Controls and measurements of the model opened through its actual catalog card.
 */
export async function openShip(page: Page, info: TestInfo, id: string, name: string) {
  await page.goto("/models.html");
  await page.getByLabel("Asset pack").selectOption("star-wars");
  const path = "/models.html?model=star-wars%2F" + id;
  const card = page.getByRole("link", { name, exact: true });
  await expect(card).toHaveAttribute("href", path);
  await card.click();
  await expect(page).toHaveURL((url) => url.pathname + url.search === path);
  await expect(page.getByRole("heading", { name, exact: true })).toBeVisible({ timeout: 30_000 });

  const canvas = page.getByLabel("3D model");
  const status = page.getByRole("region", { name: "Model preview" }).getByRole("status");
  const preset = page.getByLabel("Preset", { exact: true });
  const detail = page.getByLabel("Geometry detail");

  /** @returns Measured triangle count after the worker output is resident. */
  async function triangles() {
    await expect(status).toContainText("triangles", { timeout: 30_000 });
    await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30_000 });
    const count = Number(await status.getAttribute("data-triangles"));
    expect(count).toBeGreaterThan(0);
    return count;
  }
  /** @returns The regenerated draft's triangle count. */
  async function rebuild() {
    await expect(status).toHaveText("Draft not applied");
    await page.getByRole("button", { name: "Regenerate", exact: true }).click();
    return triangles();
  }
  /** @param provider - Expected linked operation. @param length - Tip-to-engine extent in metres. */
  async function inspect(provider: string, length: number) {
    await page.getByRole("button", { name: "Inspect", exact: true }).click();
    const facts = page.locator(".model-details dl > div");
    await expect(facts.filter({ hasText: "Provider" }).locator("dd")).toHaveText(provider);
    const bounds = await facts
      .filter({ hasText: "Width × height × depth" })
      .locator("dd")
      .innerText();
    expect(Math.max(...bounds.split(" × ").map(parseFloat))).toBeCloseTo(length, 2);
  }
  /** @param view - Fixed workbench camera. @param variant - Filename prefix for this model.
   * @returns SHA-256 of the native frame without UI overlays, also attached to the browser report.
   */
  async function capture(view: View, variant: string) {
    await page.getByLabel("Camera angle").selectOption(view);
    await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30_000 });
    const pending = page.waitForEvent("download");
    await page.getByRole("button", { name: "Save PNG" }).click();
    const file = variant + "-" + view + ".png";
    const path = info.outputPath(file);
    await (await pending).saveAs(path);
    await info.attach(file, { path, contentType: "image/png" });
    return createHash("sha256")
      .update(await readFile(path))
      .digest("hex");
  }
  /** @param variant - Filename prefix. @returns Digests of the seven distinct native camera frames. */
  async function captureViews(variant: string) {
    const frames = new Map<View, string>();
    for (const view of views) frames.set(view, await capture(view, variant));
    expect(new Set(frames.values()).size).toBe(views.length);
    return frames;
  }
  return { preset, detail, triangles, rebuild, inspect, capture, captureViews };
}
