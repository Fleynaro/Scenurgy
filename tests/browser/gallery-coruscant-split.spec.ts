import { expect, test } from "@playwright/test";

test("Coruscant towers and civic rotundas are separate, and moved bookmarks still work", async ({
  page,
}, info) => {
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  for (const [incoming, actual, named, count, file] of [
    ["city-building", "city-building", "Spire · pointed lancet", 10, "tower"],
    ["city-building", "city-rotunda", "Civic · terraced forum", 2, "forum-bookmark"],
    ["city-rotunda", "city-rotunda", "Civic · elevated rotunda", 2, "senate"],
  ] as const) {
    await page.goto(
      "/models.html?" + new URLSearchParams({ model: "star-wars/" + incoming, preset: named }),
    );
    await expect(page.locator('[data-model="star-wars/' + actual + '"]')).toBeVisible({
      timeout: 45000,
    });
    const canvas = page.getByLabel("3D model");
    await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 45000 });
    const choices = page.locator("#model-preset");
    await expect(choices.locator("option:checked")).toHaveText(named);
    await expect(choices.locator("option:not([value='-1'])")).toHaveCount(count);
    await page.getByLabel("Rendering quality", { exact: true }).selectOption("hd");
    await expect(canvas).toHaveAttribute("data-quality", "hd");
    await canvas.screenshot({ path: info.outputPath(file + ".png") });
  }
});
