import { expect, test } from "@playwright/test";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

// One entry per independent type of stroke, on the ordinary first preset.
// Named destinations and continuously adjustable dials use the same clock.
for (const [id, control, initial, goal, stop] of [
  ["wheelbarrow", "tip", 0, 0.2, "carry"],
  ["draw-well", "wind", 0.27, 0, ""],
  ["greenhouse", "slide", 0.77, 0, ""],
  ["stock-trough", "swing", 0.5, 1, "front"],
  ["windpump", "index", 0, 1, "turn"],
] as const) {
  test("retains the rural " + id + " model under live HD controls", async ({ page }, info) => {
    test.setTimeout(110000);
    if (process.env.SCENURGY_NO_GAMEPADS === "1")
      await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
    const errors: string[] = [];
    page.on("pageerror", (e) => {
      errors.push(e.message);
    });
    await page.goto("/models.html?model=rural-stock%2F" + id);
    const canvas = page.getByLabel("3D model");
    await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 45000 });
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    await page.getByLabel("Rendering quality", { exact: true }).selectOption("hd");
    await expect(canvas).toHaveAttribute("data-quality", "hd");
    await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 15000 });
    const triangles = await page.locator(".stage-info").getAttribute("data-triangles");
    const draw = async (name: string) => {
      const download = page.waitForEvent("download");
      await button("Save PNG").click();
      const path = info.outputPath(id + "-" + name + ".png");
      await (await download).saveAs(path);
      return createHash("sha256")
        .update(await readFile(path))
        .digest("hex");
    };
    await button("Interact").click();
    await expect(page.locator(".interaction-card")).toHaveAttribute("data-control", control);
    const reading = page.getByLabel("Current position");
    await expect(reading).toHaveAttribute("data-current", String(initial));
    const before = await draw("initial");
    if (stop) await page.getByLabel("Destination", { exact: true }).selectOption(stop);
    else await page.getByLabel("Target position").fill(String(goal * 100));
    await expect(reading).toHaveAttribute("data-current", String(goal), { timeout: 35000 });
    await expect(page.locator(".interaction-card")).toHaveAttribute("data-moving", "false");
    expect(await draw("active")).not.toBe(before);
    if (id === "wheelbarrow") {
      const choose = page.getByLabel("Control", { exact: true });
      await choose.selectOption(JSON.stringify(["running-gear", "roll"]));
      await expect(reading).toHaveAttribute("data-current", "0");
      const raised = await draw("raised");
      // A non-cardinal phase avoids the ten-spoke symmetry. The raised tray
      // must retain its stroke when the wheel is selected and repositioned.
      await page.getByLabel("Target position").fill("35");
      await expect(reading).toHaveAttribute("data-current", "0.35", { timeout: 20000 });
      expect(await draw("rolling")).not.toBe(raised);
      await choose.selectOption(JSON.stringify(["frame", "tip"]));
      await expect(reading).toHaveAttribute("data-current", "0.2");
    }
    await expect(page.locator(".stage-info")).toHaveAttribute("data-triangles", triangles ?? "");
    expect(errors).toEqual([]);
  });
}
