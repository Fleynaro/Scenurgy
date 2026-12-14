import { expect, test } from "@playwright/test";

test("changes the Gallery environment and sampling without replacing the model or its mesh LOD", async ({
  page,
}, info) => {
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.context().addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  const failures: string[] = [];
  page.on("pageerror", (e) => failures.push(e.message));
  await page.goto("/models.html?model=furniture%2Fsofa");
  const canvas = page.getByLabel("3D model");
  const options = page.getByLabel("Rendering quality", { exact: true });
  const scene = page.getByRole("button", { name: "Contextual scene", exact: true });
  const angle = page.getByLabel("Camera angle", { exact: true });
  const ready = async () => {
    await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 45_000 });
    await expect(page.getByRole("alert")).toHaveCount(0);
  };
  await ready();
  const owner = await canvas.elementHandle();
  const model = page.locator(".stage-info");
  const triangles = await model.getAttribute("data-triangles");
  expect(Number(triangles)).toBeGreaterThan(100);
  await expect(scene).toHaveAttribute("aria-pressed", "true");
  await expect(options).toHaveValue("standard");
  await expect(canvas).toHaveAttribute("data-stage", "deck");
  await expect(canvas).toHaveAttribute("data-quality", "standard");
  for (const tier of ["hd", "ultra", "eco", "standard"]) {
    await options.selectOption(tier);
    await ready();
    await expect(canvas).toHaveAttribute("data-quality", tier);
    await expect(model).toHaveAttribute("data-triangles", triangles ?? "");
    expect(await owner?.evaluate((node) => node.isConnected)).toBe(true);
    if (tier === "hd") await page.screenshot({ path: info.outputPath("gallery-hd.png") });
  }
  await scene.click();
  await ready();
  await expect(scene).toHaveAttribute("aria-pressed", "false");
  await expect(canvas).toHaveAttribute("data-stage", "neutral");
  await expect(angle.locator('[value="scene"]')).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 810 });
  await scene.click();
  await angle.selectOption("scene");
  await ready();
  await expect(canvas).toHaveAttribute("data-stage", "deck");
  await expect(model).toHaveAttribute("data-triangles", triangles ?? "");
  for (const control of [options, scene]) {
    await expect(control).toBeVisible();
    const box = await control.boundingBox();
    expect(box && box.x >= 0 && box.x + box.width <= 390).toBe(true);
  }
  await page.screenshot({ path: info.outputPath("gallery-compact.png") });
  expect(failures).toEqual([]);
});
