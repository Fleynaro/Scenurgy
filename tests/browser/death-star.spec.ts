import { expect, test } from "@playwright/test";
import { openShip } from "./ship-gallery";

test("Death Star combines a changing construction front and independent dish travel", async ({
  page,
}, info) => {
  // Exporting 19 full frames on the software renderer can exceed the single-view timeout.
  test.setTimeout(180_000);
  const { preset, detail, triangles, inspect, rebuild, capture, captureViews } = await openShip(
    page,
    info,
    "death-star",
    "Death Star",
  );
  const cut = page.getByLabel("Incompleteness value");
  const height = page.getByLabel("Dish height value");
  await triangles();
  await expect(cut).toHaveValue("0");
  await expect(height).toHaveValue("0");
  await inspect("star-wars:deathStarStation", 160000);
  const closed = await captureViews("complete");

  await page.getByRole("button", { name: "Parameters", exact: true }).click();
  await page.getByLabel("Live update").uncheck();
  await preset.selectOption({ label: "Death Star II" });
  await expect(cut).toHaveValue("88");
  await expect(height).toHaveValue("0");
  await rebuild();
  const open = await captureViews("unfinished");
  expect(open.get("perspective")).not.toBe(closed.get("perspective"));

  await preset.selectOption({ label: "Raised dish" });
  await expect(height).toHaveValue("85");
  await expect(cut).toHaveValue("0");
  await rebuild();
  expect(await capture("right", "raised")).not.toBe(closed.get("right"));
  await capture("front", "raised");

  await cut.fill("53");
  await cut.press("Enter");
  await expect(height).toHaveValue("85");
  const near = await rebuild();
  await capture("perspective", "mixed");
  await detail.selectOption("mid");
  const mid = await rebuild();
  expect(mid).toBeLessThan(near);
  await capture("perspective", "mixed-mid");
  await detail.selectOption("far");
  expect(await rebuild()).toBeLessThan(mid);
  await capture("perspective", "mixed-far");
});
