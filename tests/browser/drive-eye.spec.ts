import { expect, test } from "@playwright/test";
test("locks relative mouse look, presents the mounted cockpit and pauses on capture loss", async ({
  page,
  browserName,
}, info) => {
  test.skip(browserName !== "chromium", "Native pointer lock smoke uses desktop Chromium");
  test.setTimeout(120_000);
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/games.html?game=drive");
  await page.getByRole("radio", { name: /^Field/u }).check();
  await page.getByLabel("Car geometry").selectOption("eco");
  await page.getByRole("button", { name: "Start driving" }).click();
  const canvas = page.getByLabel("Driving viewport");
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 85_000 });
  await expect(canvas).toHaveAttribute("data-mouse", "captured");
  const capture = async (name: string) => {
    const body = await canvas.screenshot({ type: "jpeg", quality: 90 });
    await info.attach(name, { body, contentType: "image/jpeg" });
  };
  const bearing = async () => Number((await canvas.getAttribute("data-view"))?.split(",")[0]);
  // Headless CDP emits an equal-and-opposite recenter event for every
  // absolute mouse move under pointer lock. Send one explicit relative
  // sample while the browser's real lock owns the canvas.
  const move = (movementX: number, movementY: number) =>
    canvas.dispatchEvent("mousemove", { movementX, movementY, buttons: 0 });
  expect(await canvas.evaluate((el) => document.pointerLockElement === el)).toBe(true);
  await page.keyboard.press("Home");
  await expect(canvas).toHaveAttribute("data-view", "0.0000,0.0000,1.0000");
  // A long upward sweep now slides the camera towards the car. Reverse
  // immediately to catch excess input accumulated behind the near stop.
  const height = await canvas.evaluate((el) => el.clientHeight);
  await move(0, -height);
  const tilt = async () => Number((await canvas.getAttribute("data-view"))?.split(",")[1]);
  await expect.poll(tilt).toBeLessThan(-0.95);
  const low = await tilt();
  await capture("chase-ground-orbit");
  await move(0, Math.ceil(height * 0.06));
  await expect.poll(tilt).toBeGreaterThan(low + 0.1);
  await page.keyboard.press("Home");
  await expect(canvas).toHaveAttribute("data-view", "0.0000,0.0000,1.0000");
  await move(160, 0);
  await expect.poll(bearing).toBeLessThan(-0.1);
  await page.keyboard.press("KeyC");
  await expect(canvas).toHaveAttribute("data-camera", "Cockpit");
  await expect(canvas).toHaveAttribute("data-view", "0.0000,0.0000,1.0000");
  await capture("cockpit");
  await page.keyboard.down("KeyD");
  try {
    await move(-62, 5);
    await expect.poll(bearing).toBeGreaterThan(0.1);
    await capture("cockpit-look");
  } finally {
    await page.keyboard.up("KeyD");
  }
  // Loss need not deliver a key event, e.g. when the browser consumes Esc.
  await page.evaluate(() => {
    document.exitPointerLock();
  });
  const paused = page.getByRole("heading", { name: "Paused", exact: true });
  await expect(paused).toBeVisible();
  await expect(page.getByLabel("World materials")).toBeVisible();
  await expect(canvas).toHaveAttribute("data-mouse", "drag");
  await page.getByRole("button", { name: "Continue driving", exact: true }).click();
  await expect(canvas).toHaveAttribute("data-mouse", "captured");
  await expect(canvas).toHaveAttribute("data-camera", "Cockpit");
  await page.keyboard.press("KeyC");
  await expect(canvas).toHaveAttribute("data-camera", "Hood");
  await page.keyboard.press("Escape");
  await expect(paused).toBeVisible();
  await expect(page.getByLabel("World materials")).toBeVisible();
  await page.getByRole("button", { name: "Exit", exact: true }).click();
  expect(await page.evaluate(() => document.pointerLockElement === null)).toBe(true);
  expect(errors).toEqual([]);
});
