import { expect, test, type Page } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({
      path: "tools/provider-fixtures/no-gamepads.js",
    });
});

/** @param page - Live Asset Browser. @returns Shared model controls and renderer readiness. */
function workbench(page: Page) {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const field = (name: string) => page.getByLabel(name, { exact: true });
  const viewer = page.locator(".model-viewer");
  const state = page.locator(".stage-info");
  const canvas = field("3D model");
  const ready = async () => {
    await expect(state).toContainText("triangles", { timeout: 30000 });
    await expect(canvas).toHaveAttribute("data-ready", "true", {
      timeout: 30000,
    });
    await expect(page.getByRole("alert")).toHaveCount(0);
    return Number(await state.getAttribute("data-triangles"));
  };

  return { button, field, viewer, canvas, ready };
}

test("a clothing card opens on a real character and survives refitting, pose, history and restore", async ({
  page,
}, info) => {
  const { button, field, viewer, canvas, ready } = workbench(page);
  await page.goto("/models.html");
  await button("Wearables").click({ timeout: 30000 });
  const jacket = page.locator('[data-builder="wardrobe-deprecated/wear-wardrobe-jacket"]');
  await jacket.getByRole("link").click();
  await ready();
  await expect(viewer).toHaveAttribute("data-equipped", /wardrobe\.jacket/u);
  await expect(button("Outfit")).toHaveAttribute("aria-pressed", "true");
  const original = await canvas.elementHandle();
  await field("Character builder").selectOption("characters-deprecated/species");
  await expect(viewer).toHaveAttribute("data-character", "characters-deprecated/species", {
    timeout: 30000,
  });
  await ready();
  await field("Live update").uncheck();
  await button("Parameters").click();
  await field("Parameter group").selectOption("Species mix");
  // The first species preset has a dorsal sail. Do not ask a flush daypack
  // to pass through it: choose a different hybrid, retaining the same jacket.
  await field("Saurian value").fill("0");
  await field("Saurian value").blur();
  await field("High elf value").fill("0.53");
  await field("High elf value").blur();
  await field("Lynxkin value").fill("0.47");
  await field("Lynxkin value").blur();
  await button("Outfit").click();
  // An explicit equip submits the whole pending body as well, even in manual mode.
  await field("Equipment slot").selectOption("body:back");
  await field("Wearable or outfit").selectOption(
    "wardrobe-deprecated/wear-wardrobe-backpack",
  );
  await button("Equip").click();
  await expect(viewer).toHaveAttribute("data-equipped", /wardrobe\.backpack/u, {
    timeout: 30000,
  });
  const both = await ready();
  const dye = page.locator('.parameter-color input[type="text"]').first();
  await dye.fill("19A37F");
  await dye.blur();
  await button("Regenerate").click();
  await ready();
  await expect(dye).toHaveValue("#19A37F");
  await page.screenshot({ path: info.outputPath("outfit-workbench.png") });
  const file = page.waitForEvent("download");
  await button("Save settings").click();
  const path = info.outputPath("character.json");
  await (await file).saveAs(path);
  const remove = page
    .locator('[data-wearable="wardrobe.backpack"] button')
    .last();
  await remove.click();
  await expect(viewer).toHaveAttribute("data-equipped", /wardrobe\.jacket/u, {
    timeout: 30000,
  });
  await expect(viewer).not.toHaveAttribute(
    "data-equipped",
    /wardrobe\.backpack/u,
    {
      timeout: 30000,
    },
  );
  expect(await ready()).toBeLessThan(both);
  await button("Undo").click();
  await expect(viewer).toHaveAttribute("data-equipped", /wardrobe\.backpack/u, {
    timeout: 30000,
  });
  expect(await ready()).toBe(both);
  await button("Clear outfit").click();
  await expect(viewer).toHaveAttribute("data-equipped", "", { timeout: 30000 });
  await field("Load settings file").setInputFiles(path);
  await expect(viewer).toHaveAttribute("data-equipped", /wardrobe\.backpack/u, {
    timeout: 30000,
  });
  expect(await ready()).toBe(both);
  await expect(dye).toHaveValue("#19A37F");
  await button("Parameters").click();
  await field("Parameter group").selectOption("Species mix");
  await expect(field("Lynxkin value")).toHaveValue("0.47");
  await button("Animate").click();
  await field("Animation clip").selectOption("walk");
  await field("Animation progress").fill("42");
  await expect(button("Play animation")).toBeVisible();
  expect(await canvas.evaluate((c, first) => c === first, original)).toBe(true);
  await page.screenshot({ path: info.outputPath("outfit-in-motion.png") });
  await button("Outfit").click();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(canvas).toBeInViewport({ ratio: 0.99 });
  expect(
    await page.evaluate(() => document.body.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.screenshot({ path: info.outputPath("outfit-phone.png") });
  await page.getByRole("link", { name: "Back to models" }).click();
  await page.getByRole("link", { name: "Main menu" }).click();
  await expect.poll(() => page.workers().length).toBe(0);
});

test("a complete patrol outfit renders independently inspectable helmet and chest panels", async ({
  page,
}, info) => {
  const { button, field, viewer, ready } = workbench(page);
  await page.goto("/models.html?model=characters%2Fhuman-procedural");
  await ready();
  await button("Outfit").click();
  const picker = field("Wearable or outfit");
  const preset = picker
    .locator('optgroup[label="Outfit sets"] option')
    .filter({ hasText: "Polar patrol • segmented armor" });
  const key = await preset.getAttribute("value");
  if (!key) throw Error("Missing patrol set");
  await picker.selectOption(key);
  await button("Equip").click();
  for (const id of ["star-wars.patrol.helmet", "star-wars.patrol.cuirass"])
    await expect(viewer).toHaveAttribute(
      "data-equipped",
      new RegExp(id.replaceAll(".", "\\."), "u"),
      { timeout: 30000 },
    );
  await ready();
  await expect(viewer).toHaveAttribute("data-character", "characters-deprecated/human-procedural");
  await page.screenshot({ path: info.outputPath("patrol-outfit.png") });
  // Verify actual draw owners in the installed model, not just the submitted recipe.
  await button("Inspect").click();
  for (const [piece, part] of [
    ["helmet", "dome"],
    ["cuirass", "carapace"],
  ] as const) {
    await field("Filter parts and materials").fill(
      "star-wars.patrol." + piece + "/",
    );
    await expect(page.locator(".part-list")).toContainText(part);
  }
});

test("outfit Reset and Randomize render the selected backpack even in manual mode", async ({
  page,
}) => {
  const { button, field, viewer, ready } = workbench(page);
  await page.goto("/models.html?model=wardrobe%2Fwear-wardrobe-backpack");
  await ready();
  await expect(button("Outfit")).toHaveAttribute("aria-pressed", "true");
  await expect(viewer).toHaveAttribute("data-equipped", /wardrobe\.backpack/u);
  await field("Live update").uncheck();

  const canvasDye = field("Canvas hex");
  const original = await canvasDye.inputValue();
  await canvasDye.fill("#19A37F");
  await canvasDye.blur();
  await expect(page.locator(".stage-info")).toHaveText("Draft not applied");

  // Fix only this click's entropy so a compatible, different bag is tested
  // on the real worker and retained character, without mocking any builds.
  const previousRandom = await page.evaluateHandle(() => {
    const random = Math.random;
    Math.random = () => 0.5;
    return random;
  });
  try {
    await button("Randomize").click();
  } finally {
    await previousRandom.evaluate((random) => {
      Math.random = random;
    });
    await previousRandom.dispose();
  }
  await expect(canvasDye).toHaveValue("#800000");
  await ready();

  await button("Reset").click();
  await expect(canvasDye).toHaveValue(original);
  await ready();
  await expect(field("Live update")).not.toBeChecked();
  await expect(viewer).toHaveAttribute("data-equipped", /wardrobe\.backpack/u);
});
