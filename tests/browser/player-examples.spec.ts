import { expect, test } from "@playwright/test";

/** Expectations are external to the portable inputs. All launches exercise the
 * ordinary menu, current installed metadata and one independent host grant.
 * A card does not start rendering until the player explicitly submits it. */
for (const [title, seed, completion] of [
  ["Two roofs", "50201", "2 objects ready"],
  ["Beside the current", "50202", "1 object ready"],
  ["Sheltered cove", "50203", "4 objects ready"],
  ["Orchard court", "50204", "31 objects ready"],
  ["The last lantern", "50205", "8 objects ready"],
  ["Field school", "50206", "11 objects ready"],
  ["Rock garden", "50207", "6 objects ready"],
  ["Market day", "50208", "9 objects ready"],
  ["Ridge district", "50209", "17 objects ready"],
  ["A forest port", "50210", "8 objects ready"],
  ["A place to make things", "50101", "4 objects ready"],
  ["The woodland crossing", "50102", "5 objects ready"],
  ["High country", "50103", "3 objects ready"],
  ["Market commons", "50104", "17 objects ready"],
  ["City on two banks", "50105", "20 objects ready"],
  ["House on the hill", "50106", "7 objects ready"],
  ["Three hollows", "50107", "7 objects ready"],
  ["Glass and greenery", "50108", "12 objects ready"],
  ["Orbital relay", "50109", "15 objects ready"],
  ["The far bank", "50110", "7 objects ready"],
  ["Shift change", "50301", "6 objects ready"],
  ["Below the pines", "556", "5 objects ready"],
  ["A seated workspace", "41047", "2 pieces ready"],
  ["Two worktables", "41031", "7 pieces ready"],
  ["One seat turned away", "41001", "5 pieces ready"],
  ["Through the rock", "41027", "Terrain passage ready to explore."],
  ["Upland traverse", "41018", "Terrain ready"],
] as const) {
  test("launch a shipped input — " + title, async ({ page }, info) => {
    await page.goto("/world.html");
    await page.getByText("Ready-made examples", { exact: true }).click();
    if (seed === "41031")
      await page.locator("#ready-examples").screenshot({ path: info.outputPath("library.png") });
    await page.getByRole("button", { name: title, exact: true }).click();
    const status = page.getByRole("status", { name: "World status" });
    await expect(status).toContainText(title + " ready");
    await expect(page.getByLabel("World seed")).toHaveValue(seed);
    expect(page.workers()).toHaveLength(0);
    await page.getByRole("button", { name: "Generate world", exact: true }).click();
    await expect(status).toHaveText(completion, { timeout: 45000 });
    await expect(status).toHaveAttribute("data-world-revision", "1");
    await expect(status).toHaveAttribute("data-world-seed", seed);
    const photo = await page
      .locator("canvas:visible")
      .screenshot({ path: info.outputPath("world.png") });
    expect(photo.byteLength).toBeGreaterThan(4000);
    await page.getByRole("button", { name: "Close world" }).click();
    await expect.poll(() => page.workers().length).toBe(0);
  });
}
