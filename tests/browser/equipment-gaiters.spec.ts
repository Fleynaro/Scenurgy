import { expect, test } from "@playwright/test";

test("the trail outfit fits removable gaiters on a real character", async ({ page }, info) => {
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const viewer = page.locator(".model-viewer");
  const canvas = page.getByLabel("3D model", { exact: true });
  await page.goto("/models.html?model=characters-deprecated%2Fhuman-procedural");
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30000 });
  await button("Outfit").click();
  await page.getByLabel("Wearable or outfit").selectOption({ label: "Alpine trail · 5 items · deprecated" });
  await button("Equip").click();
  await expect(viewer).toHaveAttribute("data-equipped", /wardrobe\.gaiters/u, {
    timeout: 30000,
  });
  await expect(canvas).toHaveAttribute("data-ready", "true");
  await expect(page.getByRole("alert")).toHaveCount(0);
  const items = (await viewer.getAttribute("data-equipped"))?.split(" ") ?? [];
  expect(items).toContain("wardrobe.trousers");
  expect(items).toContain("wardrobe.runners");
  await page.getByLabel("Camera angle", { exact: true }).selectOption("perspective");
  await canvas.screenshot({ path: info.outputPath("alpine-trail.png") });
  await button("Inspect").click();
  await page.getByLabel("Filter parts and materials").fill("wardrobe.gaiters/");
  await expect(page.locator(".part-list").getByRole("button")).not.toHaveCount(0);
  await button("Outfit").click();
  await viewer
    .locator('[data-wearable="wardrobe.gaiters"]')
    .getByRole("button", { name: /^Remove /u })
    .click();
  await expect(viewer).toHaveAttribute(
    "data-equipped",
    items.filter((id) => id !== "wardrobe.gaiters").join(" "),
    { timeout: 30000 },
  );
  await expect(canvas).toHaveAttribute("data-ready", "true");
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("the same trail set renders on a blended Ash drake body", async ({ page }, info) => {
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const viewer = page.locator(".model-viewer");
  const canvas = page.getByLabel("3D model", { exact: true });
  await page.goto("/models.html?model=characters-deprecated%2Fspecies");
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30000 });
  await page.getByLabel("Preset", { exact: true }).selectOption({ label: "Ash drake" });
  await button("Outfit").click();
  await page.getByLabel("Wearable or outfit").selectOption({ label: "Alpine trail · 5 items · deprecated" });
  await button("Equip").click();
  await expect(viewer).toHaveAttribute("data-character", "characters-deprecated/species");
  await expect(viewer).toHaveAttribute("data-equipped", /wardrobe\.gaiters/u, { timeout: 30000 });
  await expect(canvas).toHaveAttribute("data-ready", "true");
  await expect(page.getByRole("alert")).toHaveCount(0);
  await page.getByLabel("Camera angle", { exact: true }).selectOption("perspective");
  await canvas.screenshot({ path: info.outputPath("ash-drake-alpine.png") });
  await button("Inspect").click();
  await page.getByLabel("Filter parts and materials").fill("wardrobe.gaiters/");
  await expect(page.locator(".part-list").getByRole("button")).not.toHaveCount(0);
});
