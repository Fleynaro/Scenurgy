import { expect, test } from "@playwright/test";

/** Exercise the real GPU readiness barrier and a second contact inside the
 * first opening. Do not expose a debug damage command to the page. */
test("fires through the walk-up facade and strikes stock behind it", async ({ page }, info) => {
  test.setTimeout(180000);
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/games.html?game=city");
  await page.getByRole("button", { name: "Start city sandbox" }).click();
  const canvas = page.getByLabel("Driving viewport");
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 110000 });
  await canvas.focus();
  await page.keyboard.press("KeyQ");
  await expect(canvas).toHaveAttribute("data-rpg", "ready", { timeout: 15000 });
  const capture = async (name: string) => {
    const path = info.outputPath(name + ".png");
    await page.screenshot({ path });
    await info.attach(name, { contentType: "image/png", path });
  };
  await capture("sight");
  await page.keyboard.press("KeyV");
  await expect(canvas).toHaveAttribute("data-building-hits", "1", { timeout: 20000 });
  await expect(canvas).toHaveAttribute("data-rocket-contact", "pin:East");
  expect(Number(await canvas.getAttribute("data-broken-panes"))).toBeGreaterThan(0);
  await expect(canvas).toHaveAttribute("data-rpg", "ready", { timeout: 15000 });
  await page.keyboard.press("KeyV");
  await expect(canvas).toHaveAttribute("data-building-hits", "2", { timeout: 20000 });
  await expect(canvas).toHaveAttribute("data-rpg", "ready", { timeout: 15000 });
  await expect(canvas).toHaveAttribute("data-rockets", "2");
  await capture("breach");
  await page.keyboard.press("KeyQ");
  await expect(canvas).toHaveAttribute("data-rpg", "off");
  await page.keyboard.press("KeyV");
  await expect(canvas).toHaveAttribute("data-rockets", "2");
  expect(errors).toEqual([]);
});
