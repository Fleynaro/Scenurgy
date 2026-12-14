import { expect, test } from "@playwright/test";

test("changes a real city's materials, scale and focused geometry without a new drive", async ({
  page,
}, info) => {
  test.setTimeout(180_000);
  // Bound the raster cost of compiling multiple actual city tiers on
  // software WebGL while covering the compact pause controls, too.
  await page.setViewportSize({ width: 660, height: 510 });
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  // Exercise the visible controls. Capture / Escape is a separate camera gate.
  await page.addInitScript(() => {
    Object.defineProperty(HTMLCanvasElement.prototype, "requestPointerLock", { value: undefined });
  });
  const failures: string[] = [];
  page.on("pageerror", (e) => failures.push(e.message));
  page.on("console", (message) => {
    if (message.type() === "error" && /shader|compile|GL_INVALID/iu.test(message.text()))
      failures.push(message.text().slice(0, 180));
  });
  await page.goto("/games.html?game=drive");
  await page.getByRole("radio", { name: /^City/u }).check();
  await page.getByLabel("Car geometry").selectOption("eco");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await button("Start driving").click();
  const canvas = page.getByLabel("Driving viewport");
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 90_000 });
  await expect(canvas).toHaveAttribute("data-world-lod", "1");
  await expect(canvas).toHaveAttribute("data-material-tier", "hd");
  const original = await canvas.elementHandle();
  const pause = async () => {
    await button("Pause").press("Enter");
    await expect(page.getByRole("heading", { name: "Paused", exact: true })).toBeVisible();
  };
  const capture = async (name: string) => {
    await info.attach(name, {
      body: await page.screenshot({ type: "jpeg", quality: 90 }),
      contentType: "image/jpeg",
    });
  };
  const resume = async () => {
    await button("Continue driving").click();
    // Wait for a new drawing epoch, not a fixed wall-clock timeout.
    await expect(canvas).toBeFocused();
    await page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          requestAnimationFrame(() =>
            requestAnimationFrame(() =>
              requestAnimationFrame(() => {
                resolve();
              }),
            ),
          );
        }),
    );
  };
  const apply = async () => {
    await button("Apply graphics").click();
    await expect(page.getByRole("status")).toHaveText("Graphics applied.", { timeout: 60_000 });
  };
  const snapshot = () =>
    canvas.evaluate((el) => {
      const { view, camera, position, page, heading } = (el as HTMLCanvasElement).dataset;
      return { view, camera, position, page, heading };
    });
  // Turn the parked car's view towards the street frontage.
  const box = await canvas.boundingBox();
  if (!box) throw Error("No driving canvas");
  await page.mouse.move(box.width * 0.34, box.height * 0.55);
  await page.mouse.down();
  await page.mouse.move(box.width * 0.585, box.height * 0.39);
  await page.mouse.up();
  await expect
    .poll(async () => Number((await snapshot()).view?.split(",")[0]), { timeout: 12_000 })
    .toBeLessThan(-1.4);
  await capture("city-default-medium-hd");
  await pause();
  await expect(page.getByLabel("World detail")).toHaveValue("1");
  await expect(page.getByLabel("World materials")).toHaveValue("hd");
  await page.getByLabel("World materials").selectOption("standard");
  await page.getByLabel("Render scale").selectOption("100");
  await apply();
  await resume();
  await expect(canvas).toHaveAttribute("data-material-tier", "standard");
  await pause();
  const before = await snapshot(),
    build = await canvas.getAttribute("data-generation-ms");
  await page.getByLabel("World materials").selectOption("ultra");
  await apply();
  await expect(canvas).toHaveAttribute("data-material-tier", "ultra");
  await expect(canvas).toHaveAttribute("data-resolution-mode", "100");
  expect(await snapshot()).toEqual(before);
  expect(await canvas.getAttribute("data-generation-ms")).toEqual(build);
  await resume();
  await expect(canvas).toHaveAttribute("data-pixel-scale", "1.00");
  await pause();
  const parked = await snapshot();
  await page.getByLabel("World detail").selectOption("0");
  await capture("city-pause");
  await apply();
  expect(await snapshot()).toEqual(parked);
  await expect(canvas).toHaveAttribute("data-world-lod", "0");
  await expect(canvas).toHaveAttribute("data-material-tier", "ultra");
  await expect(page.locator(".drive-session canvas")).toHaveCount(1);
  expect(await original?.evaluate((node) => node.isConnected)).toBe(true);
  await resume();
  await capture("city-focused");
  await page.keyboard.down("KeyW");
  try {
    await expect
      .poll(async () => Number(await canvas.getAttribute("data-speed-kmh")), { timeout: 18_000 })
      .toBeGreaterThan(1);
  } finally {
    await page.keyboard.up("KeyW");
  }
  await pause();
  await expect(page.getByLabel("World materials")).toHaveValue("ultra");
  await expect(page.getByLabel("World detail")).toHaveValue("0");
  await button("Exit").press("Enter");
  await expect(canvas).toHaveCount(0);
  expect(failures).toEqual([]);
});
