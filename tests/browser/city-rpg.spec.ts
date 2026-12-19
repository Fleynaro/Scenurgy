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
  await expect(canvas).toHaveAttribute("data-collapsed-bays", "1");
  await capture("breach");
  // Move the existing sight across to the next load-bearing pier. Use
  // pointer capture if available, otherwise drag the same angular distance.
  const width = await canvas.evaluate((e) => e.clientWidth);
  const dx = (-width * 0.215) / (2 * Math.PI);
  if (await canvas.evaluate((e) => document.pointerLockElement === e)) {
    await canvas.dispatchEvent("mousemove", {
      movementX: Math.round(dx),
      movementY: 0,
      buttons: 0,
    });
  } else {
    await page.mouse.move(width / 2, 240);
    await page.mouse.down();
    await page.mouse.move(width / 2 + dx, 240, { steps: 4 });
    await page.mouse.up();
  }
  await expect
    .poll(async () => Number((await canvas.getAttribute("data-view"))?.split(",")[0]))
    .toBeGreaterThan(0.18);
  await page.keyboard.press("KeyV");
  await expect(canvas).toHaveAttribute("data-building-hits", "3", { timeout: 20000 });
  await expect(canvas).toHaveAttribute("data-collapsed-bays", "2", { timeout: 10000 });
  expect(Number(await canvas.getAttribute("data-falling-members"))).toBeGreaterThan(0);
  await capture("collapse");
  await page.keyboard.press("KeyQ");
  await expect(canvas).toHaveAttribute("data-rpg", "off");
  await page.keyboard.press("KeyV");
  await expect(canvas).toHaveAttribute("data-rockets", "3");
  expect(errors).toEqual([]);
});

test("selects mixed street and publishes an office breach", async ({ page }, info) => {
  test.setTimeout(180000);
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/games.html?game=city");
  const choose = page.getByRole("button", { name: "Mixed street" });
  await choose.click();
  await expect(choose).toHaveAttribute("aria-pressed", "true");
  await page.screenshot({ path: info.outputPath("mixed-setup.png") });
  await page.getByRole("button", { name: "Start city sandbox" }).click();
  const canvas = page.getByLabel("Driving viewport");
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 120000 });
  await canvas.focus();
  await page.keyboard.press("KeyQ");
  await expect(canvas).toHaveAttribute("data-rpg", "ready", { timeout: 15000 });
  await page.screenshot({ path: info.outputPath("mixed-sight.png") });
  await page.keyboard.press("KeyV");
  await expect(canvas).toHaveAttribute("data-building-hits", "1", { timeout: 30000 });
  await expect(canvas).toHaveAttribute("data-rocket-contact", "pin:Office");
  await page.screenshot({ path: info.outputPath("mixed-impact.png") });
  expect(errors).toEqual([]);
});
