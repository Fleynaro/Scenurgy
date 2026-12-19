import { expect, test } from "@playwright/test";
import { openShip } from "./ship-gallery";

test("Invisible Hand renders seven gallery views and rebuilds both alternative liveries", async ({
  page,
}, info) => {
  const { preset, detail, triangles, inspect, rebuild, capture, captureViews } = await openShip(
    page,
    info,
    "invisible-hand",
    "Invisible Hand",
  );
  await triangles();
  await expect(preset.locator("option:checked")).toHaveText("Invisible Hand");
  await expect(page.getByLabel("Initial hangar opening value")).toHaveValue("100");
  await expect(page.getByLabel("Separatist insignia")).toBeChecked();
  await expect(page.getByLabel("Variation seed value")).toHaveValue("1729");
  await inspect("star-wars:providenceCruiser", 1088);
  const standard = await captureViews("separatist");

  await page.getByRole("button", { name: "Parameters", exact: true }).click();
  await page.getByLabel("Live update").uncheck();
  await preset.selectOption({ label: "Blockade stripes" });
  await expect(page.getByLabel("Livery")).toHaveValue("blockade");
  await expect(page.getByLabel("Initial hangar opening value")).toHaveValue("50");
  await rebuild();
  expect(await capture("left", "blockade")).not.toBe(standard.get("left"));

  await preset.selectOption({ label: "Graphite patrol" });
  await expect(page.getByLabel("Livery")).toHaveValue("graphite");
  await expect(page.getByLabel("Initial hangar opening value")).toHaveValue("0");
  await expect(page.getByLabel("Separatist insignia")).not.toBeChecked();
  await expect(page.getByLabel("Initial running lights")).not.toBeChecked();
  const near = await rebuild();
  expect(await capture("perspective", "graphite")).not.toBe(standard.get("perspective"));
  await detail.selectOption("far");
  expect(await rebuild()).toBeLessThan(near);
});
