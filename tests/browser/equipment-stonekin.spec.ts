import { expect, test } from "@playwright/test";

test("Stonekin can wear the same sleeved trail outfit at middle detail", async ({ page }, info) => {
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const canvas = page.getByLabel("3D model", { exact: true });
  const viewer = page.locator(".model-viewer");
  await page.goto("/models.html?model=characters-deprecated%2Fspecies");
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30000 });
  await page.getByLabel("Preset", { exact: true }).selectOption({ label: "Stonekin" });
  await page.getByLabel("Parameter group").selectOption("Representation");
  const detail = page
    .locator("select")
    .filter({ has: page.locator('option[value="mid"]') })
    .filter({ has: page.locator('option[value="far"]') });
  await expect(detail).toHaveCount(1);
  await detail.selectOption("mid");
  await expect(detail).toHaveValue("mid");
  await button("Outfit").click();
  await page.getByLabel("Wearable or outfit").selectOption({ label: "Alpine trail · 5 items · deprecated" });
  await button("Equip").click();
  await expect(viewer).toHaveAttribute("data-equipped", /wardrobe\.tee/u, { timeout: 30000 });
  await expect(viewer).toHaveAttribute("data-equipped", /wardrobe\.gaiters/u);
  await expect(canvas).toHaveAttribute("data-ready", "true");
  await expect(page.getByRole("alert")).toHaveCount(0);
  await page.getByLabel("Camera angle", { exact: true }).selectOption("perspective");
  await canvas.screenshot({ path: info.outputPath("stonekin-mid-alpine.png") });
  await button("Inspect").click();
  await page.getByLabel("Filter parts and materials").fill("wardrobe.tee/");
  await expect(page.locator(".part-list").getByRole("button")).not.toHaveCount(0);
});
