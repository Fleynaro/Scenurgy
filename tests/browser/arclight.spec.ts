import { expect, test } from "@playwright/test";
import { openShip } from "./ship-gallery";

test("Arclight cruiser renders seven gallery views and rebuilds a 1,500 m survey variant", async ({
  page,
}, info) => {
  const { preset, detail, triangles, rebuild, inspect, capture, captureViews } = await openShip(
    page,
    info,
    "arclight-cruiser",
    "Arclight cruiser",
  );

  await triangles();
  await expect(preset.locator("option:checked")).toHaveText("Fleet standard");
  await captureViews("fleet");

  await page.getByLabel("Live update").uncheck();
  await preset.selectOption({ label: "Deep survey" });
  await expect(page.getByLabel("Livery")).toHaveValue("cobalt");
  await expect(detail).toHaveValue("mid");
  const length = page.getByRole("slider", { name: "Hull length", exact: true });
  await length.press("End");
  await expect(length).toHaveValue("1500");
  const surveyTriangles = await rebuild();
  await capture("perspective", "survey-1500m-mid");
  await inspect("star-wars:arclightCruiser", 1500);

  await page.getByRole("button", { name: "Parameters", exact: true }).click();
  await detail.selectOption("far");
  expect(await rebuild()).toBeLessThan(surveyTriangles);
  await capture("perspective", "survey-1500m-far");
});
