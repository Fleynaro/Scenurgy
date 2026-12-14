import { expect, test } from "@playwright/test";
import { openShip } from "./ship-gallery";

test("Republic Gunship LAAT/i renders seven gallery views and rebuilds its patrol and medevac variants", async ({
  page,
}, info) => {
  const { preset, detail, triangles, inspect, rebuild, capture, captureViews } = await openShip(
    page,
    info,
    "laat-gunship",
    "Republic Gunship LAAT/i",
  );
  await triangles();
  await expect(preset.locator("option:checked")).toHaveText("Republic transport");
  await expect(page.getByLabel("Hull length value")).toHaveValue("17.69");
  await expect(page.getByLabel("Troop bay opening value")).toHaveValue("100");
  await expect(page.getByLabel("Side pods")).toBeChecked();
  await expect(page.getByLabel("Variation seed value")).toHaveValue("1729");
  await inspect("star-wars:laatGunship", 17.69);
  const transport = await captureViews("republic");

  await page.getByRole("button", { name: "Parameters", exact: true }).click();
  await page.getByLabel("Live update").uncheck();
  await preset.selectOption({ label: "Cobalt patrol" });
  await expect(page.getByLabel("Livery")).toHaveValue("cobalt");
  await expect(page.getByLabel("Troop bay opening value")).toHaveValue("0");
  await rebuild();
  expect(await capture("left", "patrol")).not.toBe(transport.get("left"));

  await preset.selectOption({ label: "Field medevac" });
  await expect(page.getByLabel("Troop bay opening value")).toHaveValue("65");
  await expect(page.getByLabel("Livery")).toHaveValue("ochre");
  await expect(page.getByLabel("Side pods")).not.toBeChecked();
  await expect(page.getByLabel("Running lights")).not.toBeChecked();
  const near = await rebuild();
  expect(await capture("perspective", "medevac")).not.toBe(transport.get("perspective"));
  await detail.selectOption("far");
  expect(await rebuild()).toBeLessThan(near);
  await inspect("star-wars:laatGunship", 16.8);
});
