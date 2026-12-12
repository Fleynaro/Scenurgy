import { expect, test, type Page, type TestInfo } from "@playwright/test";

test.use({ viewport: { width: 1615, height: 1050 } });

test.beforeEach(async ({ page }) => {
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.context().addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
});

/** @param page - Live asset editor. @returns The actual indexed render count, not the selected label. */
async function ready(page: Page): Promise<number> {
  await expect(page.getByLabel("3D model")).toHaveAttribute("data-ready", "true", {
    timeout: 30_000,
  });
  await expect(page.getByRole("alert")).toHaveCount(0);
  return Number(await page.locator(".stage-info").getAttribute("data-triangles"));
}

/** Use the built-in canvas export, without UI overlays or photo processing. */
async function picture(page: Page, info: TestInfo, name: string): Promise<void> {
  const acquired = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save PNG", exact: true }).click();
  await (await acquired).saveAs(info.outputPath(name + ".png"));
}

/** Move the actual camera, without cropping or enlarging exported pixels. */
async function approach(page: Page, delta: number): Promise<void> {
  await page.getByLabel("3D model").hover();
  await page.mouse.wheel(0, -delta);
  // Babylon hands the wheel delta to its inertial camera through the render loop.
  await page.evaluate(async () => {
    for (let frame = 0; frame < 24; frame++)
      await new Promise<number>((next) => requestAnimationFrame(next));
  });
}

test("Earth produces three genuinely different levels from the same near camera", async ({
  page,
}, info) => {
  await page.goto("/models.html?model=cosmos%2Fplanet&preset=Earth");
  let prior = await ready(page);
  expect(prior).toBeGreaterThan(5000);
  await picture(page, info, "earth-overview");
  await approach(page, 830);
  await picture(page, info, "earth-near");
  await page.getByLabel("Live update", { exact: true }).uncheck();
  const tiers = page
    .locator("select")
    .filter({ has: page.locator('option[value="mid"]') })
    .filter({ has: page.locator('option[value="far"]') });
  await expect(tiers).toHaveCount(1);
  for (const lod of ["mid", "far"] as const) {
    await tiers.selectOption(lod);
    await page.getByRole("button", { name: "Regenerate", exact: true }).click();
    await expect
      .poll(async () => Number(await page.locator(".stage-info").getAttribute("data-triangles")))
      .toBeLessThan(prior);
    prior = await ready(page);
    expect(prior).toBeGreaterThan(0);
    await picture(page, info, "earth-" + lod);
  }
});

test("renders individual bodies as isolated images at high detail", async ({ page }, info) => {
  for (const [id, preset, output] of [
    ["planet", "Saturn", "saturn-near"],
    ["small-body", "Rocky asteroid", "asteroid-near"],
    ["star", "", "sun-near"],
    ["galaxy", "", "galaxy-near"],
    ["nebula", "", "nebula-near"],
  ] as const) {
    const query = new URLSearchParams({ model: "cosmos/" + id });
    if (preset) query.set("preset", preset);
    await page.goto("/models.html?" + query.toString());
    expect(await ready(page)).toBeGreaterThan(1000);
    if (["small-body", "star"].includes(id)) await approach(page, 680);
    await picture(page, info, output);
  }
});

test("renders selectable planetary air, separate clouds, and an airless control", async ({
  page,
}, info) => {
  for (const [preset, output, hasAir] of [
    ["Earth", "earth-air", true],
    ["Mars", "mars-air", true],
    ["Lunar highlands", "lunar-vacuum", false],
  ] as const) {
    await page.goto(
      "/models.html?" + new URLSearchParams({ model: "cosmos/planet", preset }).toString(),
    );
    const triangles = await ready(page);
    await approach(page, 830);
    await page.getByRole("button", { name: "Inspect", exact: true }).click();
    await expect(page.getByRole("button", { name: /^atmosphere\b/u })).toHaveCount(hasAir ? 1 : 0);
    await picture(page, info, output);
    if (preset === "Earth") {
      await page.getByRole("button", { name: "Parameters", exact: true }).click();
      await page.getByLabel("Live update", { exact: true }).uncheck();
      await page.getByLabel("Parameter group").selectOption("Atmosphere");
      const cloud = page.getByRole("spinbutton", { name: "Cloud coverage value", exact: true });
      await cloud.fill("0");
      await cloud.press("Tab");
      await page.getByRole("button", { name: "Regenerate", exact: true }).click();
      await expect
        .poll(async () => Number(await page.locator(".stage-info").getAttribute("data-triangles")))
        .toBeLessThan(triangles);
      await ready(page);
      await page.getByRole("button", { name: "Inspect", exact: true }).click();
      await expect(page.getByRole("button", { name: /^atmosphere\b/u })).toHaveCount(1);
      await expect(page.getByRole("button", { name: /^weather\b/u })).toHaveCount(0);
      await picture(page, info, "earth-air-without-clouds");
    }
  }
});
