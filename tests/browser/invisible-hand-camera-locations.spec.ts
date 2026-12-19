import { expect, test } from "@playwright/test";

test("authored camera locations are conditional and navigate the resident real ship without regeneration", async ({
  page,
}, info) => {
  test.setTimeout(180_000);
  await page.addInitScript(() => {
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = new Proxy(post, {
      apply(target, worker, args: unknown[]) {
        const payload = args[0];
        if (payload && typeof payload === "object" && "kind" in payload && payload.kind === "build")
          performance.mark("authored-camera-build");
        Reflect.apply(target, worker, args);
      },
    });
  });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/models.html?model=star-wars%2Finvisible-hand");
  const canvas = page.getByLabel("3D model");
  const cameras = page.getByLabel("Camera locations", { exact: true });
  const views = page.getByLabel("Camera angle", { exact: true });
  const count = () =>
    page.evaluate(() => performance.getEntriesByName("authored-camera-build").length);
  const ready = () => expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 45000 });
  await ready();
  await expect(cameras.locator('option[value="main-hangar"]')).toHaveCount(1);
  await expect(cameras.locator('option[value="dooku"]')).toHaveCount(0);
  await page.getByLabel("Preset", { exact: true }).selectOption({ label: "Embedded decks" });
  await expect(cameras.locator('option[value="dooku"]')).toHaveCount(1, { timeout: 45000 });
  await expect(cameras.locator('option[value="grievous"]')).toHaveCount(1);
  await expect(cameras.locator('option[value="escape"]')).toHaveCount(1);
  await expect(page.getByLabel("Inspection camera")).toHaveCount(0);
  await ready();
  const installed = await count();
  expect(installed).toBeGreaterThan(0);
  for (const [id, file] of [
    ["dooku-exterior", "dooku-camera-exterior"],
    ["dooku-threshold", "dooku-camera-doorway"],
    ["dooku-bow", "dooku-camera-bow"],
  ] as const) {
    await cameras.selectOption(id);
    await ready();
    await expect(canvas).toHaveAttribute("data-camera-location", id);
    await expect(page.getByLabel("Camera location description")).toBeVisible();
    await page.screenshot({ path: info.outputPath(file + ".png") });
    await views.selectOption("left");
    await ready();
    await expect(canvas).not.toHaveAttribute("data-camera-location", id);
    await cameras.selectOption(id);
    await expect(canvas).toHaveAttribute("data-camera-location", id);
  }
  expect(await count()).toBe(installed);
  await page.goto("/models.html?model=star-wars%2Fvenator");
  await ready();
  await expect(cameras).toHaveCount(0);
  expect(errors).toEqual([]);
});
