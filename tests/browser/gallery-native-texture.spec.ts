import { expect, test } from "@playwright/test";

test("selects native asteroid source resolutions without changing mesh LOD", async ({
  page,
}, info) => {
  if (process.env.SCENURGY_NO_GAMEPADS === "1") {
    await page.context().addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  }
  const failures: string[] = [];
  page.on("pageerror", (e) => failures.push(e.message));
  await page.goto("/models.html?model=cosmos%2Fsmall-body");
  const quality = page.getByLabel("Rendering quality", { exact: true });
  const stage = page.getByLabel("3D model");
  const summary = page.locator(".stage-info");
  await expect(stage).toHaveAttribute("data-ready", "true", { timeout: 45_000 });
  await expect(quality).toHaveAttribute("data-texture-edge", "1024");
  await expect(page.getByLabel("Close-up maps · 2K")).toHaveCount(0);
  const triangles = await summary.getAttribute("data-triangles");
  expect(Number(triangles)).toBeGreaterThan(100);
  for (const [tier, edge] of [
    ["eco", "512"],
    ["hd", "2048"],
    ["ultra", "4096"],
    ["standard", "1024"],
  ] as const) {
    await quality.selectOption(tier);
    await expect(quality).toHaveAttribute("data-texture-edge", edge, { timeout: 45_000 });
    await expect(stage).toHaveAttribute("data-quality", tier);
    await expect(stage).toHaveAttribute("data-ready", "true");
    await expect(summary).toHaveAttribute("data-triangles", triangles ?? "");
    if (tier === "hd" || tier === "ultra") {
      await stage.screenshot({
        path: info.outputPath("asteroid-" + tier + ".jpg"),
        type: "jpeg",
        quality: 86,
      });
    }
  }
  expect(failures).toEqual([]);
});
