import { expect, test } from "@playwright/test";
import { openShip } from "./ship-gallery";

test("Venator-class Star Destroyer renders seven views and rebuilds its scarlet and open-hangar presets", async ({
  page,
}, info) => {
  const { preset, detail, triangles, rebuild, inspect, captureViews } = await openShip(
    page,
    info,
    "venator",
    "Venator-class Star Destroyer",
  );
  const standard = await triangles();
  await expect(preset.locator("option:checked")).toHaveText("Republic fleet");
  await expect(page.getByLabel("Variation seed value")).toHaveValue("1729");
  await inspect("star-wars:venatorCruiser", 1137);
  await captureViews("republic");

  await page.getByRole("button", { name: "Parameters", exact: true }).click();
  await page.getByLabel("Live update").uncheck();
  await preset.selectOption({ label: "Scarlet hull" });
  await expect(page.getByLabel("Livery")).toHaveValue("scarlet");
  await expect(page.getByLabel("Republic insignia")).not.toBeChecked();
  expect(await rebuild()).toBeLessThan(standard);

  await preset.selectOption({ label: "Open hangar" });
  await expect(page.getByLabel("Livery")).toHaveValue("cobalt");
  await expect(page.getByLabel("Hangar opening value")).toHaveValue("100");
  const open = await rebuild();
  await detail.selectOption("far");
  expect(await rebuild()).toBeLessThan(open);
});
