import { expect, test } from "@playwright/test";
import { createHash } from "node:crypto";

test("Ctrl and left drag zoom the live Gallery camera without stealing its other controls", async ({
  page,
}) => {
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  await page.goto("/models.html?model=furniture%2Fsofa");
  const canvas = page.getByLabel("3D model");
  const ready = () => expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 45_000 });
  await ready();
  await expect(page.locator(".stage-hint")).toContainText("Ctrl + drag");
  const box = await canvas.boundingBox();
  if (!box) throw Error("Missing Gallery canvas");
  const x = box.x + box.width * 0.5,
    y = box.y + box.height * 0.53;
  const radius = async () => Number(await canvas.getAttribute("data-camera-radius"));
  const frame = async () =>
    createHash("sha256")
      .update(await canvas.evaluate((el: HTMLCanvasElement) => el.toDataURL()))
      .digest("hex");
  const paint = () =>
    page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
  const { mouse, keyboard } = page;
  const drag = async (dx: number, dy: number, button: "left" | "right" = "left") => {
    await mouse.move(x, y);
    await mouse.down({ button });
    await mouse.move(x + dx, y + dy);
    await mouse.up({ button });
  };
  const ctrlDrag = async (dx: number, dy: number) => {
    await keyboard.down("Control");
    await drag(dx, dy);
    await keyboard.up("Control");
  };

  // Start from a selected detail. A Ctrl-left press on empty space must neither
  // select another part nor clear the existing selection as a normal click does.
  await page.getByRole("button", { name: "Inspect", exact: true }).click();
  const part = page.locator(".part-list button").first();
  await part.click();
  await expect(part).toHaveAttribute("aria-pressed", "true");
  const background = [box.x + box.width * 0.06, box.y + box.height * 0.24] as const;
  await keyboard.down("Control");
  await mouse.click(...background);
  await keyboard.up("Control");
  await expect(part).toHaveAttribute("aria-pressed", "true");
  await mouse.click(...background);
  await expect(part).toHaveAttribute("aria-pressed", "false");

  await ready();
  const start = await radius();
  expect(start).toBeGreaterThan(0);
  const originalFrame = await frame();
  await ctrlDrag(70, 0);
  await paint();
  expect(await frame()).toBe(originalFrame);
  // Move straight outside the canvas in one event to exercise real pointer
  // capture and release. A large horizontal delta must not steer the camera.
  await ctrlDrag(box.width * 0.51, -64);
  await expect.poll(async () => (await radius()) / start).toBeCloseTo(Math.pow(2, -64 / 180), 2);
  await ctrlDrag(0, 64);
  await expect.poll(async () => (await radius()) / start).toBeCloseTo(1, 2);

  // Tab/window focus can be lost before the mouse button is released.
  await keyboard.down("Control");
  await mouse.move(x, y);
  await mouse.down();
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await mouse.move(x, y + 90);
  await mouse.up();
  await keyboard.up("Control");
  await paint();
  expect((await radius()) / start).toBeCloseTo(1, 2);

  // A real frame still changes for unmodified orbit and right-button pan;
  // neither is supposed to change the radius.
  for (const button of ["left", "right"] as const) {
    await page.getByRole("button", { name: "Fit model" }).click();
    await ready();
    const before = await frame(),
      beforeRadius = await radius();
    await drag(60, 28, button);
    await expect.poll(frame).not.toBe(before);
    expect(await radius()).toBeCloseTo(beforeRadius, 3);
  }
  const beforeWheel = await radius();
  await mouse.wheel(0, -120);
  await expect.poll(radius).toBeLessThan(beforeWheel);

  await page.getByRole("button", { name: "Flight mode" }).click();
  const flight = page.getByRole("group", { name: "Flight mode" });
  await expect(flight).toHaveAttribute("data-phase", "Ready");
  await ready();
  const flightRadius = await radius(),
    flightFrame = await frame();
  await ctrlDrag(40, -40);
  await expect.poll(frame).not.toBe(flightFrame);
  expect(await radius()).toBeCloseTo(flightRadius, 3);
  await page.getByRole("button", { name: "Exit flight" }).click();
  await expect(flight).toHaveCount(0);

  // Ortho elevations must work too, including after the Flight lease detached
  // and restored Babylon's default controls.
  await page.getByLabel("Camera angle").selectOption("front");
  await ready();
  const front = await radius();
  await ctrlDrag(0, -55);
  await expect.poll(radius).toBeLessThan(front * 0.9);
});
