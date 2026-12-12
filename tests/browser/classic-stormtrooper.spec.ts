import { expect, test } from "@playwright/test";

test("classic armor removes only the helmet and reveals the original face", async ({
  page,
}, info) => {
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });

  const buttons = (name: string) => page.getByRole("button", { name, exact: true });
  const viewer = page.locator(".model-viewer");
  const canvas = page.getByLabel("3D model", { exact: true });
  const core = "star-wars.classic.";
  const helmet = core + "helmet";
  const camera = page.getByLabel("Camera angle", { exact: true });
  const filter = page.getByLabel("Filter parts and materials");
  const draws = page.locator(".part-list");
  const actualFace = draws.getByRole("button", {
    name: "mouth characters:finish.lip",
    exact: true,
  });

  await page.goto("/models.html?model=characters%2Fhuman");
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30_000 });
  await buttons("Outfit").click();
  const picker = page.getByLabel("Wearable or outfit");
  await picker.selectOption({ label: "Classic stormtrooper · 9 items" });
  await buttons("Equip").click();
  const row = viewer.locator('[data-wearable="' + helmet + '"]');
  await expect(row).toBeVisible({ timeout: 30_000 });
  await expect(viewer).toHaveAttribute("data-equipped", /star-wars\.classic\.helmet/u);
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30_000 });
  await expect(page.getByRole("alert")).toHaveCount(0);
  const worn = ((await viewer.getAttribute("data-equipped")) ?? "").split(" ").filter(Boolean);
  expect(worn.filter((piece) => piece.startsWith(core))).toHaveLength(9);
  await camera.selectOption("front");
  await buttons("Grid").click();
  await canvas.screenshot({ path: info.outputPath("classic-stormtrooper-front.png") });
  await camera.selectOption("perspective");
  await canvas.screenshot({ path: info.outputPath("classic-stormtrooper-three-quarter.png") });
  await buttons("Inspect").click();
  await filter.fill(core + "cuirass/");
  const plates = draws.getByRole("button");
  await expect(plates.first()).toBeVisible();
  const chestBefore = await plates.allTextContents();
  await filter.fill("mouth");
  await expect(actualFace).toHaveCount(0);

  await buttons("Outfit").click();
  await row.getByRole("button", { name: /^Remove /u }).click();
  await expect(viewer).toHaveAttribute(
    "data-equipped",
    worn.filter((p) => p !== helmet).join(" "),
    {
      timeout: 30_000,
    },
  );
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30_000 });
  await expect(viewer).toHaveAttribute("data-character", "characters/human");
  await camera.selectOption("front");
  await canvas.screenshot({ path: info.outputPath("classic-stormtrooper-helmet-off.png") });
  await buttons("Inspect").click();
  await filter.fill(core + "cuirass/");
  expect(await plates.allTextContents()).toEqual(chestBefore);
  await filter.fill("mouth");
  await expect(actualFace).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});
