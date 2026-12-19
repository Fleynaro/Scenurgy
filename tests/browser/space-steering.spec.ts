import { expect, test } from "@playwright/test";

test("a fast coasting turn follows the sight through a roll, then S stops without reversing", async ({
  page,
}, info) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 820, height: 550 });
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/games.html?game=space");
  await page.getByLabel("Pilot ship").selectOption("star-wars/x-wing");
  // Free flight: no background collision can account for sideways motion.
  await page.getByLabel("First nearby ship").selectOption("");
  await page.getByLabel("Second nearby ship").selectOption("");
  await page.getByLabel("Ship geometry").selectOption("eco");
  await page.getByLabel("Materials").selectOption("standard");
  await page.getByLabel("Control scheme").selectOption("legacy");
  await page.getByRole("button", { name: "Start flight" }).click();
  const canvas = page.getByLabel("Space flight viewport", { exact: true });
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 65000 });
  const sight = page.getByLabel("Ship forward reticle").locator("circle");
  await expect(sight).toBeVisible();
  await canvas.focus();
  const speed = () => canvas.getAttribute("data-speed-mps").then(Number);
  const stats = () =>
    canvas.evaluate((node) => {
      const [x = 0, y = 0, z = 0, w = 1] = (node.dataset.attitude ?? "").split(",").map(Number);
      const [a = 0, b = 0, c = 0] = (node.dataset.position ?? "").split(",").map(Number);
      return {
        a,
        b,
        c,
        z,
        dx: 2 * (x * z + y * w),
        dy: 2 * (y * z - x * w),
        dz: 1 - 2 * (x * x + y * y),
      };
    });
  const budget = { timeout: 15000 };
  await page.keyboard.down("ShiftLeft");
  await expect.poll(speed, budget).toBeGreaterThan(45);
  await page.keyboard.up("ShiftLeft");
  const start = await stats();
  if (await canvas.evaluate((node) => node.ownerDocument.pointerLockElement === node)) {
    // Headless engines can issue a synthetic re-centering event on lock.
    // Inject one unambiguous relative delta via the real canvas listener.
    await canvas.dispatchEvent("mousemove", { movementX: -94, movementY: 35 });
  } else {
    await page.mouse.move(444, 270);
    await page.mouse.down();
    await page.mouse.move(350, 305, { steps: 4 });
    await page.mouse.up();
  }
  await page.keyboard.down("KeyD");
  await expect.poll(async () => Math.abs((await stats()).z), budget).toBeGreaterThan(0.04);
  await expect.poll(async () => (await stats()).dx, budget).toBeGreaterThan(0.15);
  const cruise = await speed();
  await expect
    .poll(async () => {
      const { a, b, c } = await stats();
      return Math.hypot(a - start.a, b - start.b, c - start.c);
    }, budget)
    .toBeGreaterThan(cruise * 1.3);
  const from = await stats();
  await info.attach("flight-rolling", {
    body: await page.screenshot({ type: "jpeg", quality: 90 }),
    contentType: "image/jpeg",
  });
  await page.keyboard.up("KeyD");
  await page.keyboard.down("KeyA");
  await expect.poll(async () => (await stats()).c - from.c, budget).toBeGreaterThan(cruise * 0.5);
  await page.keyboard.up("KeyA");
  const to = await stats();
  const x = to.a - from.a,
    y = to.b - from.b,
    z = to.c - from.c;
  const dot = (x * to.dx + y * to.dy + z * to.dz) / Math.hypot(x, y, z);
  expect(dot).toBeGreaterThan(0.99995);
  expect(Math.hypot(from.dx - to.dx, from.dy - to.dy, from.dz - to.dz)).toBeLessThan(0.001);
  const dotBox = await sight.boundingBox(),
    frame = await canvas.boundingBox();
  if (!dotBox || !frame) throw Error("The view lost its forward marker");
  expect(Math.abs(dotBox.x + dotBox.width / 2 - frame.x - frame.width / 2)).toBeLessThan(0.3);
  expect(Math.abs(dotBox.y + dotBox.height / 2 - frame.y - frame.height / 2)).toBeLessThan(0.3);
  await page.keyboard.down("KeyS");
  await expect.poll(speed, budget).toBe(0);
  const stop = await canvas.getAttribute("data-position");
  await page.keyboard.down("ShiftLeft");
  await info.attach("flight-stopped", {
    body: await page.screenshot({ type: "jpeg", quality: 90 }),
    contentType: "image/jpeg",
  });
  await expect(canvas).toHaveAttribute("data-position", stop ?? "");
  await page.keyboard.up("ShiftLeft");
  await page.keyboard.up("KeyS");
  expect(errors).toEqual([]);
});
