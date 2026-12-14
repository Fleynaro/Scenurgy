import { expect, test } from "@playwright/test";
import { openShip } from "./ship-gallery";

test("Venator-class Star Destroyer renders seven views and rebuilds its scarlet and open-hangar presets", async ({
  page,
}, info) => {
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  const { preset, detail, triangles, rebuild, inspect, captureViews } = await openShip(
    page,
    info,
    "venator",
    "Venator-class Star Destroyer",
  );
  const standard = await triangles();
  await expect(preset.locator("option:checked")).toHaveText("Republic fleet");
  await expect(page.getByLabel("Variation seed value")).toHaveValue("1729");
  await inspect("star-wars:venatorRefit", 1137);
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
  const mounted = page.getByLabel("Generate interiors");
  await expect(mounted).toBeChecked();
  const open = await rebuild();
  const params = page.getByRole("button", { name: "Parameters", exact: true });
  const inspectTab = page.getByRole("button", { name: "Inspect", exact: true });
  const facts = page.locator(".model-details dl > div");
  await inspectTab.click();
  await expect(facts.filter({ hasText: "Mounted rooms" }).locator("dd")).toHaveText("3");
  await params.click();
  await mounted.uncheck();
  expect(await rebuild()).toBeLessThan(open);
  await inspectTab.click();
  await expect(facts.filter({ hasText: "Mounted rooms" }).locator("dd")).toHaveText("0");
  await params.click();
  await mounted.check();
  await detail.selectOption("far");
  expect(await rebuild()).toBeLessThan(open);
  await inspectTab.click();
  await expect(facts.filter({ hasText: "Interiors" }).locator("dd")).toHaveText(
    "Omitted at far LOD",
  );
});
