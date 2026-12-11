import { expect, test } from "@playwright/test";
import { openShip } from "./ship-gallery";

test("Millennium Falcon renders seven gallery views and rebuilds both sensor and paint variants", async ({
  page,
}, info) => {
  const { preset, detail, triangles, inspect, rebuild, capture, captureViews } = await openShip(
    page,
    info,
    "millennium-falcon",
    "Millennium Falcon",
  );
  await triangles();
  await expect(preset.locator("option:checked")).toHaveText("Millennium Falcon");
  const dish = page.getByLabel("Sensor dish");
  const angle = page.getByLabel("Dish angle value");
  const weathering = page.getByLabel("Weathering value");
  const seed = page.getByLabel("Variation seed value");
  await expect(dish).toHaveValue("round");
  await expect(angle).toHaveValue("18");
  await expect(weathering).toHaveValue("85");
  await expect(seed).toHaveValue("1729");
  await inspect("star-wars:yt1300Freighter", 34.75);
  const standard = await captureViews("classic");

  await page.getByRole("button", { name: "Parameters", exact: true }).click();
  await page.getByLabel("Live update").uncheck();
  await preset.selectOption({ label: "Blue refit" });
  await expect(page.getByLabel("Livery")).toHaveValue("blue");
  await expect(dish).toHaveValue("rectangular");
  await expect(angle).toHaveValue("35");
  await expect(weathering).toHaveValue("15");
  await expect(seed).toHaveValue("911");
  await rebuild();
  expect(await capture("perspective", "blue")).not.toBe(standard.get("perspective"));

  await preset.selectOption({ label: "Silent runner" });
  await expect(page.getByLabel("Livery")).toHaveValue("graphite");
  await expect(dish).toHaveValue("round");
  await expect(angle).toHaveValue("5");
  await expect(page.getByLabel("Running lights")).not.toBeChecked();
  await expect(page.getByLabel("Engine glow value")).toHaveValue("12");
  await expect(seed).toHaveValue("2603");
  const near = await rebuild();
  expect(await capture("back", "graphite")).not.toBe(standard.get("back"));
  await detail.selectOption("far");
  expect(await rebuild()).toBeLessThan(near);
});
