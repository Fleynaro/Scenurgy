import { expect, test } from "@playwright/test";
test("rail editor opens the fleet, switches applicable controls and renders a long consist", async ({
  page,
}, info) => {
  test.setTimeout(180000);
  await page.goto("/models.html?model=vehicles%2Fmodular-train");
  const canvas = page.getByLabel("3D model");
  const status = page.getByRole("region", { name: "Model preview" }).getByRole("status");
  const preset = page.getByLabel("Preset", { exact: true });
  const vessel = page.getByRole("combobox", { name: "Vessel finish", exact: true });
  /** @returns Triangle count after the new draft has been uploaded. */
  async function ready() {
    await expect(status).toContainText("triangles", { timeout: 45000 });
    await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30000 });
    return Number(await status.getAttribute("data-triangles"));
  }
  /** @returns Triangle count for an explicitly requested heavy preview. */
  async function apply() {
    await expect(status).toHaveText("Draft not applied");
    await page.getByRole("button", { name: "Regenerate", exact: true }).click();
    return ready();
  }
  expect(await ready()).toBeGreaterThan(0);
  await expect(preset.locator("option")).toHaveCount(48);
  await expect(vessel).toHaveCount(0);
  await page.getByRole("button", { name: "Browse 48 presets" }).click();
  const tiles = page.getByRole("group", { name: "Preset previews" });
  const tank = tiles.getByRole("button", { name: "Black oil" });
  await expect
    .poll(() =>
      tank.locator("img").evaluate((el: HTMLImageElement) => [el.naturalWidth, el.naturalHeight]),
    )
    .toEqual([1800, 1440]);
  await tank.click();
  await page.getByRole("button", { name: "Hide previews" }).click();
  await expect(vessel).toHaveValue("gunmetal");
  const near = await apply();
  await page.getByLabel("Geometry detail").selectOption("far");
  expect(await apply()).toBeLessThan(near);
  await preset.selectOption({ label: "Continental freight" });
  expect(await apply()).toBeGreaterThan(60000);
  await page.getByRole("button", { name: "Inspect", exact: true }).click();
  await expect(
    page.locator(".model-details dl > div").filter({ hasText: "Cars" }).locator("dd"),
  ).toHaveText("64");
  await info.attach("long-train", { body: await canvas.screenshot(), contentType: "image/png" });
});
