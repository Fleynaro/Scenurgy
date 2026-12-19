import { expect, test } from "@playwright/test";

test("flies through Invisible Hand's opening and walks beside the landed X-wing", async ({
  page,
}, info) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // This route uses keyboard input only. Do not lock the real cursor on a shared Windows host.
  await page.addInitScript(() => {
    Object.defineProperty(Element.prototype, "requestPointerLock", { value: undefined });
  });
  await page.goto("/games.html");
  await page.getByRole("link", { name: "Space flight" }).click();
  await page.getByRole("button", { name: "Approach Invisible Hand hangar" }).click();
  const canvas = page.getByLabel("Space flight viewport", { exact: true });
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 90_000 });
  await expect(canvas).toHaveAttribute("data-aboard", "false");
  await expect(canvas).toHaveAttribute("data-cast", "x-wing,invisible-hand");
  if (await page.getByRole("button", { name: "Continue flight" }).isVisible()) {
    await page.getByRole("button", { name: "Continue flight" }).click();
  }
  await page.screenshot({ path: info.outputPath("approach.png") });
  await info.attach("approach", {
    path: info.outputPath("approach.png"),
    contentType: "image/png",
  });
  await canvas.focus();
  await page.keyboard.down("KeyW");
  try {
    await expect
      .poll(() => canvas.getAttribute("data-speed-mps").then(Number), { timeout: 15_000 })
      .toBeGreaterThan(12);
  } finally {
    await page.keyboard.up("KeyW");
  }
  await expect(canvas).toHaveAttribute("data-aboard", "true", { timeout: 30_000 });
  await expect(canvas).toHaveAttribute("data-camera", "Invisible Hand · Main hangar");
  const point = await canvas.getAttribute("data-walk-position");
  expect(point).toMatch(/^-?\d+\.\d+,-?\d+\.\d+,-?\d+\.\d+$/u);
  await page.screenshot({ path: info.outputPath("landed.png") });
  await info.attach("landed", { path: info.outputPath("landed.png"), contentType: "image/png" });
  await page.keyboard.down("KeyW");
  try {
    await expect(canvas).not.toHaveAttribute("data-walk-position", point ?? "");
  } finally {
    await page.keyboard.up("KeyW");
  }
  await page.screenshot({ path: info.outputPath("walk.png") });
  await info.attach("walk", { path: info.outputPath("walk.png"), contentType: "image/png" });
  await page.keyboard.press("KeyR");
  await expect(canvas).toHaveAttribute("data-aboard", "false");
  await expect(canvas).toHaveAttribute("data-ready", "true");
  expect(errors).toEqual([]);
});
