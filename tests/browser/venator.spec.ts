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
  await expect(facts.filter({ hasText: "Mounted rooms" }).locator("dd")).toHaveText("5");
  await params.click();
  await mounted.uncheck();
  expect(await rebuild()).toBeLessThan(open);
  await inspectTab.click();
  await expect(facts.filter({ hasText: "Mounted rooms" }).locator("dd")).toHaveText("2");
  await params.click();
  await mounted.check();
  await detail.selectOption("far");
  expect(await rebuild()).toBeLessThan(open);
  await inspectTab.click();
  await expect(facts.filter({ hasText: "Interiors" }).locator("dd")).toHaveText(
    "Side hangars only at far LOD",
  );
});

test("Venator cameras navigate only resident installed rooms", async ({ page }, info) => {
  test.setTimeout(180_000);
  await page.goto("/models.html?model=star-wars%2Fvenator");
  const canvas = page.getByLabel("3D model");
  const cameras = page.getByLabel("Camera locations", { exact: true });
  const ready = () => expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 45_000 });
  await ready();
  await expect(cameras.locator("option")).toHaveCount(7);
  await canvas.screenshot({ path: info.outputPath("default-ship.png") });
  for (const location of ["aftbay-context", "aftbay-approach", "aftbay"]) {
    await cameras.selectOption(location);
    await ready();
    await expect(canvas).toHaveAttribute("data-camera-location", location);
    await canvas.screenshot({ path: info.outputPath("default-" + location + ".png") });
  }
  // The aperture must remain recognizable at fleet distance, not just in
  // a room-only preview. Match the oblique view at each render detail.
  const meshLod = page.getByLabel("Mesh LOD", { exact: true });
  const counter = page.getByRole("region", { name: "Model preview" }).locator("[data-triangles]");
  // Budget envelopes are for the complete default build, not a single bay.
  // Allow the independent outer pod authoring to simplify detail within them.
  for (const [lod, min, max] of [
    ["mid", 18500, 21200],
    ["far", 6300, 7000],
  ] as const) {
    await meshLod.selectOption(lod);
    await expect
      .poll(
        async () => {
          const count = Number(await counter.getAttribute("data-triangles"));
          return count >= min && count <= max;
        },
        { timeout: 45_000 },
      )
      .toBe(true);
    await cameras.selectOption("aftbay-approach");
    await expect(canvas).toHaveAttribute("data-camera-location", "aftbay-approach");
    await canvas.screenshot({ path: info.outputPath(lod + "-approach.png") });
  }
  await meshLod.selectOption("near");
  await expect
    .poll(
      async () => {
        const count = Number(await counter.getAttribute("data-triangles"));
        return count >= 50000 && count <= 55000;
      },
      { timeout: 45_000 },
    )
    .toBe(true);
  await page.getByLabel("Preset", { exact: true }).selectOption({ label: "Republic flight deck" });
  await expect(cameras.locator("option")).toHaveCount(13, { timeout: 45_000 });
  for (const location of [
    "forebay",
    "aftbay",
    "bridgeDeck-exterior",
    "bridgeDeck",
    "bridgeDeck-bow",
    "portBridgeDeck",
    "portBridgeDeck-bow",
  ]) {
    await cameras.selectOption(location);
    await ready();
    await expect(canvas).toHaveAttribute("data-camera-location", location);
    await expect(page.getByLabel("Camera location description")).toBeVisible();
    await canvas.screenshot({ path: info.outputPath(location + ".png") });
  }
});

test("operates the separate starboard doors from Interact and sees the diamond open", async ({
  page,
}, info) => {
  test.setTimeout(75_000);
  await page.goto("/models.html?model=star-wars%2Fvenator");
  const canvas = page.getByLabel("3D model");
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 45_000 });
  await page.getByLabel("Camera locations", { exact: true }).selectOption("aftbay-approach");
  await page.getByRole("button", { name: "Interact", exact: true }).click();
  const panel = page.getByRole("region", { name: "Live controls" });
  const selector = panel.getByLabel("Control", { exact: true });
  await selector.selectOption({ label: "Starboard hangar doors" });
  const now = panel.getByLabel("Current position");
  await expect(now).toHaveAttribute("data-current", "1");
  await panel.getByRole("button", { name: "Closed", exact: true }).click();
  await expect(now).toHaveAttribute("data-current", "0", { timeout: 12_000 });
  await canvas.screenshot({ path: info.outputPath("side-doors-closed.png") });
  const slider = panel.getByLabel("Target position"),
    box = await slider.boundingBox();
  if (!box) throw Error("Missing door slider");
  await slider.click({ position: { x: box.width * 0.25, y: box.height * 0.5 } });
  const goal = Number(await slider.inputValue()) / 100;
  expect(goal).toBeGreaterThan(0.19);
  expect(goal).toBeLessThan(0.31);
  await expect
    .poll(async () => Number(await now.getAttribute("data-current")), { timeout: 12_000 })
    .toBeCloseTo(goal, 4);
  await canvas.screenshot({ path: info.outputPath("side-doors-part.png") });
  await panel.getByRole("button", { name: "Open", exact: true }).click();
  await expect(now).toHaveAttribute("data-current", "1", { timeout: 12_000 });
  await canvas.screenshot({ path: info.outputPath("side-doors-open.png") });
  await selector.selectOption({ label: "Main hangar doors" });
  await expect(now).toHaveAttribute("data-current", "0");
});
