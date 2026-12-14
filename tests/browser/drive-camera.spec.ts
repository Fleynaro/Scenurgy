import { expect, test } from "@playwright/test";

test("orbits the driving view without steering and keeps the pause and mode controls separate", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => {
    Object.defineProperty(HTMLCanvasElement.prototype, "requestPointerLock", {
      value: () => Promise.reject(new DOMException("Disabled", "NotAllowedError")),
    });
  });
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({
      path: "tools/provider-fixtures/no-gamepads.js",
    });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/games.html?game=drive");
  await page.getByRole("radio", { name: /^Field/u }).check();
  await page.getByLabel("Car geometry").selectOption("eco");
  await page.getByRole("button", { name: "Start driving" }).click();
  const canvas = page.getByLabel("Driving viewport");
  await expect(canvas).toHaveAttribute("data-ready", "true", {
    timeout: 85_000,
  });
  const box = await canvas.boundingBox();
  if (!box) throw Error("Missing driving viewport");
  const move = (left: number, top: number) =>
    page.mouse.move(box.x + left * box.width, box.y + top * box.height);
  const view = async (index: number) =>
    Number((await canvas.getAttribute("data-view"))?.split(",")[index]);
  const picture = async (name: string) => {
    const body = await canvas.screenshot({ type: "jpeg", quality: 86 });
    await info.attach(name, { body, contentType: "image/jpeg" });
  };
  await picture("chase");
  const heading = Number(await canvas.getAttribute("data-heading"));
  await move(0.24, 0.45);
  await page.mouse.down();
  await move(0.49, 0.55);
  await page.mouse.up();
  await expect.poll(() => view(0)).toBeCloseTo(-Math.PI / 2, 1);
  await expect.poll(() => view(1)).toBeCloseTo(0.23, 1);
  expect(Number(await canvas.getAttribute("data-heading"))).toBeCloseTo(heading, 2);
  await picture("side");
  await page.keyboard.down("Control");
  await page.mouse.down();
  await move(0.49, 0.4);
  await page.mouse.up();
  await page.keyboard.up("Control");
  await expect.poll(() => view(2)).toBeLessThan(0.9);
  await expect.poll(() => view(0)).toBeCloseTo(-Math.PI / 2, 1);
  await page.keyboard.press("Home");
  await expect(canvas).toHaveAttribute("data-view", "0.0000,0.0000,1.0000");
  await page.keyboard.press("KeyC");
  await expect(canvas).toHaveAttribute("data-camera", "Cockpit");
  await page.keyboard.press("KeyC");
  await expect(canvas).toHaveAttribute("data-camera", "Hood");
  await page.getByRole("button", { name: "Camera", exact: true }).click();
  await expect(canvas).toHaveAttribute("data-camera", "Overhead");
  await page.keyboard.press("KeyC");
  await expect(canvas).toHaveAttribute("data-camera", "Chase");
  await move(0.25, 0.45);
  await page.mouse.down();
  try {
    await page.keyboard.down("KeyW");
    await move(0.73, 0.38);
    await expect
      .poll(async () => Number(await canvas.getAttribute("data-speed-kmh")), {
        timeout: 14_000,
      })
      .toBeGreaterThan(3);
    await expect.poll(() => view(0)).toBeLessThan(-2.9);
    await picture("front-in-motion");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("heading", { name: "Paused", exact: true })).toBeVisible();
    const stopped = await canvas.getAttribute("data-view");
    await move(0.22, 0.38);
    await page.keyboard.up("KeyW");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("heading", { name: "Paused", exact: true })).not.toBeVisible();
    await move(0.54, 0.49);
    await expect(canvas).toHaveAttribute("data-view", stopped ?? "");
  } finally {
    await page.mouse.up();
    await page.keyboard.up("KeyW");
  }
  await page.getByRole("button", { name: "Exit", exact: true }).click();
  expect(errors).toEqual([]);
});
