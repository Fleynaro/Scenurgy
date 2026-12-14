import { expect, test } from "@playwright/test";

test("launches a selected ship, displays the pilot, and pauses one visible space arena", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 820, height: 560 });
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({
      path: "tools/provider-fixtures/no-gamepads.js",
    });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/games.html");
  await page.getByRole("link", { name: "Space flight" }).click();
  await page.getByLabel("Pilot ship").selectOption("star-wars/x-wing");
  await page.getByLabel("First nearby ship").selectOption("star-wars/venator");
  await page.getByLabel("Second nearby ship").selectOption("");
  await page.getByLabel("Ship geometry").selectOption("eco");
  const start = page.getByRole("button", { name: "Start flight" });
  await expect(start).toBeEnabled();
  await start.click();
  const canvas = page.getByLabel("Space flight viewport", { exact: true });
  await expect(canvas).toHaveAttribute("data-ready", "true", {
    timeout: 75000,
  });
  await expect(canvas).toHaveAttribute("data-seat", "true");
  await expect(canvas).toHaveAttribute("data-bodies", "2");
  await expect(canvas).toHaveAttribute("data-display-lods", "near,near");
  await expect(page.getByText("Laser bolt", { exact: true })).toBeVisible();
  await expect(page.locator(".space-sight")).toBeVisible();
  const startPosition = await canvas.getAttribute("data-position");
  expect(startPosition).toBeTruthy();
  await canvas.focus();
  await page.keyboard.down("KeyW");
  try {
    await expect
      .poll(async () => Number(await canvas.getAttribute("data-speed-mps")), {
        timeout: 15000,
      })
      .toBeGreaterThan(1);
    await expect(canvas).not.toHaveAttribute("data-position", startPosition ?? "");
  } finally {
    await page.keyboard.up("KeyW");
  }
  // Abstract arcade actions publish countable events to the same mounted
  // scene, not a second game or a different asset builder.
  await page.keyboard.down("KeyF");
  try {
    await expect
      .poll(async () => Number(await canvas.getAttribute("data-launches")), {
        timeout: 15000,
      })
      .toBeGreaterThan(0);
    await expect
      .poll(async () => Number(await canvas.getAttribute("data-hits")), {
        timeout: 15000,
      })
      .toBeGreaterThan(0);
  } finally {
    await page.keyboard.up("KeyF");
  }
  await expect
    .poll(async () => Number(await canvas.getAttribute("data-cuts")), { timeout: 25000 })
    .toBeGreaterThan(0);
  // Boost does not require a second key, and Space can cancel all drift.
  const speed = () => canvas.getAttribute("data-speed-mps").then(Number);
  const cruise = await speed();
  await page.keyboard.down("ShiftLeft");
  try {
    await expect.poll(speed, { timeout: 12000 }).toBeGreaterThan(cruise + 8);
  } finally {
    await page.keyboard.up("ShiftLeft");
  }
  await page.keyboard.down("Space");
  try {
    await expect.poll(speed, { timeout: 12000 }).toBeLessThan(0.4);
  } finally {
    await page.keyboard.up("Space");
  }
  const heading = await canvas.getAttribute("data-attitude");
  await page.keyboard.down("KeyD");
  try {
    await expect(canvas).not.toHaveAttribute("data-attitude", heading ?? "");
  } finally {
    await page.keyboard.up("KeyD");
  }
  const capture = async (name: string) => {
    await info.attach(name, {
      body: await page.screenshot({ type: "jpeg", quality: 90 }),
      contentType: "image/jpeg",
    });
  };
  await capture("space-chase");
  await page.keyboard.press("KeyC");
  await expect(canvas).toHaveAttribute("data-camera", "Cockpit");
  await capture("space-cockpit");
  // Reset clears both cockpit motion and target condition. From the
  // authored aligned formation, repeated fantasy pulses retire the old hull.
  await page.keyboard.press("KeyC");
  await page.keyboard.press("KeyC");
  await page.keyboard.press("KeyR");
  await page.keyboard.down("KeyF");
  try {
    await expect
      .poll(async () => Number(await canvas.getAttribute("data-disabled")), {
        timeout: 20000,
      })
      .toBeGreaterThan(0);
    await expect(canvas).toHaveAttribute("data-contact-integrity", "0.000");
  } finally {
    await page.keyboard.up("KeyF");
  }

  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { name: "Paused" })).toBeVisible();
  const parked = await canvas.getAttribute("data-position");
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      }),
  );
  await expect(canvas).toHaveAttribute("data-position", parked ?? "");
  await page.getByRole("button", { name: "Exit", exact: true }).click();
  await expect(start).toBeVisible();
  await expect(canvas).toHaveCount(0);
  expect(await page.evaluate(() => document.pointerLockElement)).toBeNull();
  expect(errors).toEqual([]);
});
