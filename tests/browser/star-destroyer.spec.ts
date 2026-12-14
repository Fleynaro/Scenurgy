import { expect, test } from "@playwright/test";
import { openShip } from "./ship-gallery";

test("Imperial Star Destroyer exposes the ventral dock and seven engines", async ({
  page,
}, info) => {
  const { preset, detail, triangles, inspect, rebuild, capture, captureViews } = await openShip(
    page,
    info,
    "star-destroyer",
    "Imperial Star Destroyer",
  );
  const near = await triangles();
  await expect(preset.locator("option:checked")).toHaveText("Imperial fleet");
  await expect(page.getByLabel("Hull length value")).toHaveValue("1600");
  await expect(page.getByLabel("Hangar opening value")).toHaveValue("100");
  await expect(page.getByLabel("Panel density value")).toHaveValue("85");
  await expect(page.getByLabel("Variation seed value")).toHaveValue("1729");
  await expect(page.getByLabel("Engine glow")).toBeChecked();
  await expect(page.getByLabel("Running lights")).toBeChecked();
  await inspect("star-wars:imperialCruiser", 1600);
  const fleet = await captureViews("fleet");
  await page.getByRole("button", { name: "Parameters", exact: true }).click();
  await page.getByLabel("Live update").uncheck();
  // Compare like-for-like projections. Neither switch changes the camera,
  // scale or panel seed. The separate CPU probes check the actual hit owners.
  await preset.selectOption({ label: "Sealed hangar" });
  await expect(page.getByLabel("Hangar opening value")).toHaveValue("0");
  await rebuild();
  expect(await capture("bottom", "sealed")).not.toBe(fleet.get("bottom"));
  await preset.selectOption({ label: "Silent running" });
  await expect(page.getByLabel("Engine glow")).not.toBeChecked();
  await expect(page.getByLabel("Running lights")).not.toBeChecked();
  await expect(page.getByLabel("Hangar opening value")).toHaveValue("100");
  expect(await rebuild()).toBe(near);
  expect(await capture("back", "silent")).not.toBe(fleet.get("back"));
  // Restore identical controls before successively requesting both coarser levels.
  await preset.selectOption({ label: "Imperial fleet" });
  await detail.selectOption("mid");
  const mid = await rebuild();
  expect(mid).toBeLessThan(near);
  expect(await capture("perspective", "mid")).not.toBe(fleet.get("perspective"));
  await detail.selectOption("far");
  expect(await rebuild()).toBeLessThan(mid);
  expect(await capture("perspective", "far")).not.toBe(fleet.get("perspective"));
  await inspect("star-wars:imperialCruiser", 1600);
});
