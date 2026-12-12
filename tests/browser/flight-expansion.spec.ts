import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";

/** @param page - A fresh terrain or restored session after public generation.
 * @returns Its actual keyboard/gesture surface; fail rather than poking an internal scene. */
async function enter(page: Page) {
  const button = page.getByRole("button", { name: "Free flight" });
  await expect(button).toBeVisible({ timeout: 45000 });
  await button.click();
  await expect(page.locator("#viewport")).toBeFocused();
  const extension = page.getByRole("button", { name: "Extend terrain" });
  await expect(extension).toBeVisible();
  return extension;
}

test("G follows signed motion with one worker, retains window overlap and recovers a verified spectator bookmark", async ({
  page,
  context,
}, info) => {
  const errors: Error[] = [];
  page.on("pageerror", (e) => errors.push(e));
  await page.goto("/world.html");
  await page.getByLabel("World seed").fill("41017");
  await page.getByRole("button", { name: "Generate world", exact: true }).click();
  const status = page.locator("#status");
  await expect(status).toHaveText("Terrain ready", { timeout: 45000 });
  const worker = page.workers()[0];
  const id = await status.getAttribute("data-world-id");
  const g = await enter(page);
  await page.keyboard.press("Control+g");
  await expect(g).toHaveAttribute("data-expansion", "off");
  await page.keyboard.press("g");
  await expect(g).toHaveAttribute("data-expansion", "streaming", { timeout: 40000 });
  await expect(status).toHaveAttribute("data-flight-streaming", "true");
  await expect(status).toHaveAttribute("data-resident-tiles", "25");
  await expect(status).toHaveAttribute("data-flight-loads", "25");
  await expect(status).toHaveAttribute("data-world-revision", "1");
  await expect(status).toHaveAttribute("data-collision-ready", "false");
  await expect(status).toHaveAttribute("data-resident-bodies", "0");
  await page.screenshot({ path: info.outputPath("expansion-entry.png") });
  const initial = Number(await status.getAttribute("data-flight-x"));
  await page.keyboard.down("d");
  try {
    await expect
      .poll(async () => Number(await status.getAttribute("data-flight-x")), { timeout: 25000 })
      .toBeLessThan(initial);
    await expect(page.locator("[data-position]")).toHaveAttribute("data-position", /^-/, {
      timeout: 15000,
    });
  } finally {
    await page.keyboard.up("d");
  }
  await expect(g).toHaveAttribute("data-expansion", "streaming", { timeout: 25000 });
  expect(Number(await status.getAttribute("data-flight-loads"))).toBeGreaterThan(25);
  expect(Number(await status.getAttribute("data-flight-loads"))).toBeLessThan(
    Number(await status.getAttribute("data-flight-windows")) * 25,
  );
  expect(Number(await status.getAttribute("data-flight-units"))).toBe(25);
  expect(Number(await status.getAttribute("data-flight-bytes"))).toBeLessThanOrEqual(
    25 * 512 * 1024,
  );
  const position = page.locator("[data-position]");
  await expect(position).toHaveAttribute("data-position", /^-/, { timeout: 10000 });
  const saved = await position.getAttribute("data-position");
  const recipe = await status.getAttribute("data-flight-recipe");
  const focus = await status.evaluate((node) => [
    node.getAttribute("data-flight-x"),
    node.getAttribute("data-flight-z"),
  ]);
  if (!id || !saved || !recipe) throw Error("Missing signed frame or World");
  await page.screenshot({ path: info.outputPath("expansion-west.png") });
  await page.getByRole("button", { name: "Exit flight" }).click();
  await expect(status).toHaveText("Terrain ready", { timeout: 20000 });
  await expect(status).toHaveAttribute("data-resident-tiles", "2");
  await expect(status).toHaveAttribute("data-collision-ready", "true");
  expect(page.workers()).toHaveLength(1);
  expect(page.workers()[0]).toBe(worker);
  await page.getByRole("button", { name: "Save checkpoint" }).click();
  await expect(page.getByRole("status", { name: "Checkpoint status" })).toHaveText(
    "Checkpoint saved.",
  );
  await page.getByRole("button", { name: "Close world" }).click();
  await expect.poll(() => page.workers().length).toBe(0);

  const cold = await context.newPage();
  cold.on("pageerror", (e) => errors.push(e));
  await cold.goto("/");
  await cold.getByRole("link", { name: "Continue" }).click();
  const resumed = await enter(cold);
  await resumed.click();
  await expect(resumed).toHaveAttribute("data-expansion", "streaming", { timeout: 40000 });
  await expect(cold.locator("#status")).toHaveAttribute("data-world-id", id);
  await expect(cold.locator("#status")).toHaveAttribute("data-flight-recipe", recipe);
  await expect(cold.locator("[data-position]")).toHaveAttribute("data-position", saved);
  expect(
    await cold
      .locator("#status")
      .evaluate((node) => [node.getAttribute("data-flight-x"), node.getAttribute("data-flight-z")]),
  ).toEqual(focus);
  await cold.screenshot({ path: info.outputPath("expansion-cold.png") });
  await cold.getByRole("button", { name: "Reset view" }).click();
  await expect(resumed).toHaveAttribute("data-expansion", "off");
  await cold.keyboard.press("g");
  await cold.keyboard.press("Escape");
  await expect(cold.locator("#status")).toHaveAttribute("data-flight-streaming", "false");
  await expect(cold.locator("#status")).toHaveAttribute("data-collision-ready", "true", {
    timeout: 20000,
  });
  expect(errors).toEqual([]);
});

test("G installs real cut-bank cave triangles outside the committed core and retires their projection on exit", async ({
  page,
}) => {
  const errors: Error[] = [];
  page.on("pageerror", (e) => errors.push(e));
  await page.goto("/world.html");
  await page.getByLabel("World seed").fill("50103");
  await page.getByRole("button", { name: "Generate world", exact: true }).click();
  const status = page.locator("#status");
  await expect(status).toHaveText("Terrain ready", { timeout: 45000 });
  const extension = await enter(page);
  await page.keyboard.press("g");
  await expect(extension).toHaveAttribute("data-expansion", "streaming", { timeout: 40000 });
  await expect(status).toHaveAttribute("data-flight-cave-triangles", /^[1-9][0-9]+$/);
  await expect(status).toHaveAttribute("data-world-revision", "1");
  await expect(status).toHaveAttribute("data-resident-bodies", "0");
  await page.getByRole("button", { name: "Exit flight" }).click();
  await expect(status).toHaveAttribute("data-collision-ready", "true", { timeout: 20000 });
  expect(await status.getAttribute("data-flight-cave-triangles")).toBeNull();
  expect(errors).toEqual([]);
});
