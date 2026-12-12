import { expect, test } from "@playwright/test";
import { fileURLToPath } from "node:url";
import type * as LargeSketchFixture from "./site-large-preview.fixture";
import { updatedHue } from "../integration/player/large-standard-sketch";
import { archive } from "./player-checkpoint";

test("ordinary large Composer refreshes a precise edit only where the cell description changes", async ({
  page,
}, info) => {
  test.skip(
    info.project.name === "chromium-production",
    "Portable input uses the dev module server.",
  );
  test.setTimeout(160_000);
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.context().addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  await page.goto("/world.html?type=site");
  const source =
    "/@fs/" + fileURLToPath(new URL("./site-large-preview.fixture.ts", import.meta.url));
  const preset = await page.evaluate(async (path) => {
    const fixture = (await import(path)) as typeof LargeSketchFixture;
    return fixture.largePreset();
  }, source);
  await page.locator("#preset-file").setInputFiles({
    name: "large-ordinary-survey.json",
    mimeType: "application/json",
    buffer: Buffer.from(preset),
  });
  await expect(page.locator("#preset-status")).toHaveText("Preset loaded for review.", {
    timeout: 30_000,
  });
  const action = (name: string) => page.getByRole("button", { name, exact: true });
  await action("Edit spatial sketch").click();
  const grid = page.getByRole("grid", { name: "Site grid" });
  await expect(grid).toHaveAttribute("aria-rowcount", "48");
  const centre = page.locator("#site-cell-24-25");
  const centreBefore = await centre.getAttribute("aria-label");
  expect(centreBefore).toContain("Pin beacon · zone.survey0 · zone.survey1");
  const corner = page.locator("#site-cell-0-0");
  await expect(corner).toHaveAccessibleName(/zone.survey0/);
  await action("Forest").click();
  await page.getByText("Landscape & appearance", { exact: true }).click();
  await grid.focus();
  const trace = await page.evaluate((hue) => {
    const field = document.querySelector<HTMLInputElement>('[aria-label="Palette hue (°)"]');
    const matrix = document.querySelector(".site-grid");
    if (!field || !matrix) throw Error("Missing normal site controls");
    // Count real label probes rather than asserting unstable headless timing.
    // Only time the normal DOM handlers; the same hook is used before and after.
    let reads = 0;
    const original = Object.getOwnPropertyDescriptor(Element.prototype, "getAttribute");
    if (!original || typeof original.value !== "function") throw Error("Missing label accessor");
    const read = original.value as (this: Element, name: string) => string | null;
    Object.defineProperty(Element.prototype, "getAttribute", {
      ...original,
      value(this: Element, name: string) {
        if (name === "aria-label" && this.classList.contains("site-cell")) reads++;
        return read.call(this, name);
      },
    });
    const measure = (fn: () => void) => {
      reads = 0;
      const start = performance.now();
      fn();
      return { reads, milliseconds: performance.now() - start };
    };
    try {
      const palette = measure(() => {
        field.value = String(hue);
        field.dispatchEvent(new Event("change", { bubbles: true }));
      });
      const paint = measure(() => {
        matrix.dispatchEvent(
          new KeyboardEvent("keydown", { key: " ", bubbles: true, cancelable: true }),
        );
      });
      return { palette, paint };
    } finally {
      Object.defineProperty(Element.prototype, "getAttribute", original);
    }
  }, updatedHue);
  await info.attach("editor-work", {
    body: JSON.stringify(trace),
    contentType: "application/json",
  });
  console.log("large-preview", JSON.stringify(trace));
  await expect(corner).toHaveAccessibleName(/Forest 1.*zone.survey0/);
  await expect(centre).toHaveAttribute("aria-label", centreBefore ?? "");
  await expect(grid).toHaveAttribute("aria-activedescendant", "site-cell-0-0");
  await action("Undo edit").click();
  await expect(corner).not.toHaveAccessibleName(/Forest 1/);
  await grid.press("Space");
  await expect(corner).toHaveAccessibleName(/Forest 1.*zone.survey0/);
  // Moving the existing pin must invalidate both endpoints, then restore the
  // same labels and native badge on Undo without losing the current cursor.
  await page.getByLabel("Selected object", { exact: true }).selectOption("beacon");
  await action("Place pin").click();
  await grid.press("Space");
  await expect(corner).toHaveAccessibleName(/Forest 1.*Pin beacon.*zone.survey0/);
  await expect(centre).not.toHaveAccessibleName(/Pin beacon/);
  await action("Undo edit").click();
  await expect(corner).not.toHaveAccessibleName(/Pin beacon/);
  await expect(centre).toHaveAttribute("aria-label", centreBefore ?? "");
  await expect(grid).toHaveAttribute("aria-activedescendant", "site-cell-0-0");
  const build = action("Build JSON draft");
  if (!(await build.isVisible())) await page.getByText("Director JSON", { exact: true }).click();
  await build.click();
  const raw = page.getByLabel("World.Generate JSON");
  await expect(raw).toBeEnabled();
  expect(await raw.inputValue()).toContain("[0,0,1]");
  await action("Generate from JSON").click();
  const status = page.getByRole("status", { name: "World status" });
  await expect(status).toHaveText("13 objects ready", { timeout: 75_000 });
  await action("Save checkpoint").click();
  await expect(page.getByRole("status", { name: "Checkpoint status" })).toHaveText(
    "Checkpoint saved.",
  );
  const saved = await archive(page);
  const checkpoint = new Map(saved.entries).get(saved.slot.digest)?.checkpoint;
  expect(checkpoint?.batches[0]?.events).toContainEqual(
    expect.objectContaining({
      kind: "Asset.Bind",
      binding: expect.objectContaining({
        owner: "site:beacon",
        pose: expect.objectContaining({ position: [91.875, 0, 95.625] }),
      }),
    }),
  );
  expect(trace.palette.reads).toBe(0);
  expect(trace.paint.reads).toBeLessThanOrEqual(2);
});
