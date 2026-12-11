import { expect, test } from "@playwright/test";
import { openShip } from "./ship-gallery";

test("Munificent frigate renders seven views, both refits and a resized hull at every LOD", async ({
  page,
}, info) => {
  // Thirty-one native PNG exports share the same software-rendered workbench.
  test.setTimeout(270_000);
  const model = "Munificent-class star frigate";
  const provider = "star-wars:munificentFrigate";
  const { preset, detail, triangles, inspect, rebuild, capture, captureViews } = await openShip(
    page,
    info,
    "munificent",
    model,
  );
  const span = page.getByLabel("Wing span value");
  const fins = page.getByLabel("Fin height value");
  const livery = page.getByLabel("Livery");
  const insignia = page.getByLabel("Insignia");
  const seed = page.getByLabel("Variation seed value");
  await triangles();
  await expect(preset.locator("option:checked")).toHaveText(model);
  await expect(livery).toHaveValue("separatist");
  await expect(span).toHaveValue("100");
  await expect(fins).toHaveValue("100");
  await expect(insignia).toBeChecked();
  await expect(seed).toHaveValue("1729");
  await inspect(provider, 825);
  const standard = await captureViews("separatist");

  // Apply each draft once. An unrelated live rebuild would make it possible
  // to capture the previous hull while the new controls are already visible.
  await page.getByRole("button", { name: "Parameters", exact: true }).click();
  await page.getByLabel("Live update").uncheck();
  await preset.selectOption({ label: "Banking Clan" });
  await expect(livery).toHaveValue("banking");
  await expect(span).toHaveValue("115");
  await expect(fins).toHaveValue("110");
  await expect(page.getByLabel("Weathering value")).toHaveValue("25");
  await expect(seed).toHaveValue("911");
  await rebuild();
  expect(await capture("perspective", "banking")).not.toBe(standard.get("perspective"));

  await preset.selectOption({ label: "Silent picket" });
  await expect(livery).toHaveValue("graphite");
  await expect(span).toHaveValue("78");
  await expect(fins).toHaveValue("72");
  await expect(insignia).not.toBeChecked();
  await expect(page.getByLabel("Running lights")).not.toBeChecked();
  await expect(page.getByLabel("Engine glow value")).toHaveValue("12");
  await expect(seed).toHaveValue("2603");
  await rebuild();
  expect(await capture("back", "graphite")).not.toBe(standard.get("back"));
  const graphite = await capture("perspective", "graphite");
  expect(graphite).not.toBe(standard.get("perspective"));

  // Push three geometric controls to opposite boundaries. Preserve the same
  // paint, lighting and seed across all 21 frames so the only variable in
  // each three-way camera comparison is the requested representation.
  const length = page.getByLabel("Hull length value");
  await length.fill("630");
  await length.press("Enter");
  await span.fill("125");
  await span.press("Enter");
  await fins.fill("130");
  await fins.press("Enter");
  await expect(seed).toHaveValue("2603");
  await expect(preset.locator("option:checked")).toHaveText("Custom settings");
  const near = await rebuild();
  const wide = await captureViews("custom-near");
  expect(wide.get("perspective")).not.toBe(graphite);
  await detail.selectOption("mid");
  const mid = await rebuild();
  expect(mid).toBeLessThan(near);
  await captureViews("custom-mid");
  await detail.selectOption("far");
  expect(await rebuild()).toBeLessThan(mid);
  await inspect(provider, 630);
  await captureViews("custom-far");
});
