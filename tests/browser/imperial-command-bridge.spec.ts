import { expect, test } from "@playwright/test";

test("opens the mounted Imperial bridge from outside and both real internal cameras", async ({
  page,
}, info) => {
  test.setTimeout(180000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1550, height: 940 });
  await page.goto("/models.html?model=star-wars%2Fstar-destroyer");
  const canvas = page.getByLabel("3D model");
  const cameras = page.getByLabel("Camera locations", { exact: true });
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 90000 });
  await page.getByLabel("Rendering quality", { exact: true }).selectOption("hd");
  for (const id of [
    "imperial-command-head",
    "imperial-bridge-exterior",
    "imperial-bridge",
    "imperial-bridge-bow",
    "imperial-bridge-aft",
  ]) {
    await cameras.selectOption(id);
    await expect(canvas).toHaveAttribute("data-camera-location", id);
    await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 25000 });
    await page.evaluate(
      () =>
        new Promise<void>((done) =>
          requestAnimationFrame(() => requestAnimationFrame(() => done())),
        ),
    );
    await canvas.screenshot({ path: info.outputPath(id + ".jpg"), quality: 91 });
  }
  await expect(cameras.locator('option[value="mb2-hangar-port"]')).toHaveCount(1);
  await expect(cameras.locator('option[value="mb2-hangar-starboard"]')).toHaveCount(1);
  expect(errors).toEqual([]);
});
