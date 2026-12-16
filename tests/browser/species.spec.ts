import { expect, test } from "@playwright/test";

// Use the same opt-in as the motion storyboard on hosts without native gamepads.
test.beforeEach(async ({ page }) => {
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
});

test("mixes multiple species, edits clothing and retains the animated face on a smaller mesh", async ({
  page,
}, info) => {
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const field = (name: string) => page.getByLabel(name, { exact: true });
  const status = page.locator(".stage-info");
  const canvas = field("3D model");
  const ready = async () => {
    await expect(status).toContainText("triangles", { timeout: 30000 });
    await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30000 });
    return Number(await status.getAttribute("data-triangles"));
  };
  await page.goto("/models.html?model=characters-deprecated%2Fspecies");
  await ready();
  await button("Browse 36 presets").click();
  const presets = page.getByRole("group", { name: "Preset previews" });
  await expect(presets.getByRole("button")).toHaveCount(36);
  await expect
    .poll(() =>
      presets
        .locator("img")
        .first()
        .evaluate((element: HTMLImageElement) => element.naturalWidth),
    )
    .toBeGreaterThan(0);
  await page.screenshot({ path: info.outputPath("species-picker.png") });
  await button("Hide previews").click();
  await field("Parameter group").selectOption("Species mix");
  for (const [name, n] of [
    ["Saurian", "0.39"],
    ["Lynxkin", "0.61"],
  ] as const) {
    const weight = field(name + " value");
    await weight.fill(n);
    await weight.blur();
    await expect(weight).toHaveValue(n);
  }
  await field("Parameter group").selectOption("Wardrobe");
  await page.getByRole("combobox", { name: /^Top/ }).selectOption("suit");
  await page.getByRole("combobox", { name: /^Gloves/ }).selectOption("full");
  await button("Regenerate").click();
  const near = await ready();
  await button("Animate").click();
  await button("Face close-up").click();
  await button("Smile").click();
  await field("Animation clip").selectOption("walk");
  await field("Animation progress").fill("42");
  await expect(button("Play animation")).toBeVisible();
  const smile = await field("mouthSmileLeft").inputValue();
  expect(Number(smile)).toBeGreaterThan(0);
  await page.screenshot({ path: info.outputPath("hybrid-smile.png") });
  await button("Parameters").click();
  await field("Parameter group").selectOption("Representation");
  await page.getByLabel("Geometry detail").selectOption("far");
  await button("Regenerate").click();
  expect(await ready()).toBeLessThan(near);
  await button("Animate").click();
  await expect(field("Animation clip")).toHaveValue("walk");
  await expect(field("Animation progress")).toHaveValue("42");
  await expect(field("mouthSmileLeft")).toHaveValue(smile);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(canvas).toBeInViewport({ ratio: 0.99 });
  expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(390);
});
