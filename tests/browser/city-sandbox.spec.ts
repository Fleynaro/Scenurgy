import { expect, test } from "@playwright/test";

test("walks and runs, boards a parked car, drives and exits in the same generated scene", async ({
  page,
}, info) => {
  test.setTimeout(145_000);
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/games.html");
  await page.getByRole("link", { name: "City sandbox" }).click();
  await page.getByRole("button", { name: "Start city sandbox" }).click();
  const canvas = page.getByLabel("Driving viewport");
  const speed = async () => Number(await canvas.getAttribute("data-speed-kmh"));
  const mode = (value: string) =>
    expect(canvas).toHaveAttribute("data-city-mode", value, { timeout: 15_000 });
  await Promise.race([
    expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 100_000 }),
    page
      .getByRole("alert")
      .waitFor({ timeout: 105_000 })
      .then(async () => {
        throw Error(await page.getByRole("alert").innerText());
      }),
  ]);
  await mode("walking");
  expect(Number(await canvas.getAttribute("data-parked-cars"))).toBeGreaterThan(1);
  const start = await canvas.getAttribute("data-position");
  await canvas.focus();
  await expect(page.getByText("F · Enter car", { exact: true })).toBeVisible();
  const elevation = async () => Number((await canvas.getAttribute("data-position"))?.split(",")[1]);
  const groundY = await elevation();
  const height = await canvas.evaluate((el) => el.clientHeight);
  if (await canvas.evaluate((el) => document.pointerLockElement === el)) {
    await canvas.dispatchEvent("mousemove", { movementX: 0, movementY: -height, buttons: 0 });
  } else {
    await page.mouse.move(120, height * 0.78);
    await page.mouse.down();
    await page.mouse.move(120, -height * 0.22, { steps: 5 });
    await page.mouse.up();
  }
  await expect
    .poll(async () => Number((await canvas.getAttribute("data-view"))?.split(",")[1]), {
      timeout: 10_000,
    })
    .toBeLessThan(-1.5);
  await page.keyboard.press("Home");
  await expect(canvas).toHaveAttribute("data-view", "0.0000,0.0000,1.0000");

  // The start faces the parked car. Use real keyboard events rather than
  // moving the actor or altering the boxes from a test-only hook.
  const footing = async () => canvas.getAttribute("data-city-footing");
  await page.keyboard.down("KeyW");
  try {
    await page.keyboard.press("Space");
    await expect.poll(footing, { intervals: [40], timeout: 10_000 }).toBe("air");
    await expect.poll(footing, { intervals: [40], timeout: 12_000 }).toBe("raised");
  } finally {
    await page.keyboard.up("KeyW");
  }
  expect(await elevation()).toBeGreaterThan(groundY + 1.1);
  await page.keyboard.press("KeyF");
  await mode("walking");
  await expect(canvas).toHaveAttribute("data-city-car", "-1");
  await info.attach("city-roof", {
    body: await canvas.screenshot({ type: "jpeg", quality: 90 }),
    contentType: "image/jpeg",
  });
  await page.keyboard.press("KeyR");
  await expect(canvas).toHaveAttribute("data-city-footing", "ground");
  await page.keyboard.down("KeyS");
  try {
    await expect.poll(speed, { timeout: 10_000 }).toBeGreaterThan(4);
  } finally {
    await page.keyboard.up("KeyS");
  }
  await expect(canvas).not.toHaveAttribute("data-position", start ?? "");

  await page.keyboard.down("ShiftLeft");
  await page.keyboard.down("KeyS");
  try {
    await expect.poll(speed, { timeout: 10_000 }).toBeGreaterThan(11);
  } finally {
    await page.keyboard.up("KeyS");
    await page.keyboard.up("ShiftLeft");
  }

  await page.keyboard.press("KeyR");
  await expect(canvas).not.toHaveAttribute("data-city-car", "-1");
  await expect(page.getByText("F · Enter car", { exact: true })).toBeVisible();
  await page.keyboard.press("KeyF");
  await mode("entering");
  await expect
    .poll(async () => Number(await canvas.getAttribute("data-boarding-door")))
    .toBeGreaterThan(0.1);
  await mode("driving");
  await expect(canvas).toHaveAttribute("data-occupants", "1");
  const entering = await canvas.getAttribute("data-position");

  await page.keyboard.down("KeyW");
  try {
    await expect.poll(speed, { timeout: 15_000 }).toBeGreaterThan(4);
  } finally {
    await page.keyboard.up("KeyW");
  }
  await expect(canvas).not.toHaveAttribute("data-position", entering ?? "");
  await page.keyboard.down("Space");
  try {
    await expect.poll(speed, { timeout: 12_000 }).toBeLessThan(1);
  } finally {
    await page.keyboard.up("Space");
  }
  await page.keyboard.press("KeyF");
  await mode("exiting");
  await mode("walking");
  await expect(canvas).toHaveAttribute("data-occupants", "0");
  await expect(canvas).toHaveAttribute("data-boarding-door", "0.0000");

  await info.attach("city-session", {
    body: JSON.stringify(
      await canvas.evaluate((el) => (el instanceof HTMLCanvasElement ? { ...el.dataset } : {})),
    ),
    contentType: "application/json",
  });
  expect(errors).toEqual([]);
});
