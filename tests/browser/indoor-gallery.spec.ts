import { expect, test } from "@playwright/test";

test("edits a kitchen preset and opens furniture through normal Gallery discovery", async ({
  page,
}, info) => {
  if (process.env.SCENURGY_NO_GAMEPADS === "1") {
    await page.context().addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  }
  await page.goto("/models.html?model=indoor-props%2Fkettle&preset=Orbital+galley");
  const canvas = page.getByLabel("3D model");
  const modelPreset = page.locator("#model-preset option:checked");
  const triangles = page.locator(".stage-info");
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30_000 });
  await expect(modelPreset).toHaveText("Orbital galley");
  const originalMesh = await triangles.getAttribute("data-triangles");
  expect(Number(originalMesh)).toBeGreaterThan(100);
  await page.locator("#model-preset").selectOption({ label: "Electric jug" });
  await expect(modelPreset).toHaveText("Electric jug");
  await expect(triangles).not.toHaveAttribute("data-triangles", originalMesh ?? "", {
    timeout: 30_000,
  });
  await expect(canvas).toHaveAttribute("data-ready", "true");
  await canvas.screenshot({ path: info.outputPath("gallery-kettle.png") });

  await page.goto("/models.html?model=furniture%2Fsofa");
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30_000 });
  await expect(page.locator('[data-model="furniture/sofa"]')).toBeVisible();
  expect(Number(await triangles.getAttribute("data-triangles"))).toBeGreaterThan(100);
  await expect(page.getByRole("alert")).toHaveCount(0);
  await canvas.screenshot({ path: info.outputPath("gallery-sofa.png") });
});
