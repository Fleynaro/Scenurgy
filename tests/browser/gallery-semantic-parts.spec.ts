import { expect, test } from "@playwright/test";
import { createHash } from "node:crypto";

test.use({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });

test("Models picks an exact shared-mesh tyre, mirror and window and the selected door works in both places", async ({
  page,
}, info) => {
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.context().addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  await page.addInitScript(() => {
    const post = Object.getOwnPropertyDescriptor(Worker.prototype, "postMessage")
      ?.value as Worker["postMessage"];
    Worker.prototype.postMessage = new Proxy(post, {
      apply(original, worker, args: unknown[]) {
        const data = args[0];
        if (data && typeof data === "object" && "kind" in data && data.kind === "build")
          performance.mark("semantic-build");
        Reflect.apply(original, worker, args);
      },
    });
  });
  await page.goto("/models.html?model=vehicles%2Fmodern-car&preset=Carmine+S+%C2%B7+Sports+sedan");
  const canvas = page.getByLabel("3D model", { exact: true });
  const ready = () => expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 40_000 });
  await ready();
  await page.getByLabel("Camera angle", { exact: true }).selectOption("right");
  await ready();
  const inspect = page.locator(".part-info");
  const stageAction = page.locator(".model-stage .selected-part-action");
  const inspectorAction = inspect.locator(".selected-part-action");
  const count = () => page.evaluate(() => performance.getEntriesByName("semantic-build").length);
  const builds = await count();

  /** Coordinates are projections of unobstructed triangles at the fixture's
   * fixed orthographic right view, normalized by the actual canvas aperture. */
  const pick = async (u: number, v: number, part: string) => {
    const bounds = await canvas.boundingBox();
    if (!bounds) throw Error("Missing model viewport");
    await page.mouse.click(bounds.x + bounds.width * u, bounds.y + bounds.height * v);
    await expect(inspect).toHaveAttribute("data-part", part);
    await ready();
  };
  const pixels = () =>
    canvas.evaluate((el: HTMLCanvasElement) => {
      // Compare actual framebuffer colors at fixed framing; no overlays or
      // inspector pixels flow into this independent readback.
      const copy = document.createElement("canvas");
      copy.width = 224;
      copy.height = 160;
      const ctx = copy.getContext("2d");
      if (!ctx) throw Error("Missing color readback");
      ctx.drawImage(el, 0, 0, copy.width, copy.height);
      return [...ctx.getImageData(0, 0, copy.width, copy.height).data];
    });
  const digest = async () =>
    createHash("sha256")
      .update(await canvas.evaluate((el: HTMLCanvasElement) => el.toDataURL()))
      .digest("hex");

  const clean = await pixels();
  await pick(0.207, 0.531, "frontRight.tyre");
  await expect(inspect.locator("strong")).toContainText(/tyre/i);
  await expect(stageAction).toHaveText("Forward · Roll wheels");
  await expect(inspectorAction).toHaveText("Forward · Roll wheels");
  const colored = await pixels();
  let changed = 0;
  for (let k = 0; k < clean.length; k += 4) {
    if (
      [0, 1, 2].some(
        (channel) => Math.abs(Number(clean[k + channel]) - Number(colored[k + channel])) > 12,
      )
    ) {
      changed++;
      const x = ((k / 4) % 224) / 224;
      // Only the selected sidewall lights up. Its adjacent tread is part of
      // the very same moving material draw, but has its own semantic owner.
      expect(x).toBeLessThan(0.31);
      expect(x).toBeGreaterThan(0.13);
    }
  }
  expect(changed).toBeGreaterThan(10);
  await page.screenshot({ path: info.outputPath("exact-front-right-tyre.jpg"), type: "jpeg" });

  await pick(0.38, 0.431, "cabin.right.mirror.signal");
  await expect(inspect.locator("strong")).toContainText(/mirror indicator/i);
  await pick(0.38, 0.44, "cabin.right.mirror");
  await expect(inspect.locator("strong")).toContainText(/wing mirror/i);
  await pick(0.499, 0.446, "cabin.right.front");
  await expect(inspect.locator("strong")).toContainText(/side window/i);

  await pick(0.354, 0.533, "rightFrontDoor");
  await expect(stageAction).toHaveText("Open · Front right door");
  await expect(inspectorAction).toHaveText("Open · Front right door");
  const closed = await digest();
  await stageAction.click();
  await expect(inspectorAction).toHaveText("Close · Front right door");
  await expect.poll(digest).not.toBe(closed);
  await expect(inspect).toHaveAttribute("data-part", "rightFrontDoor");
  // Let the actual low-cost live clock finish before saving a visual proof.
  await page.waitForTimeout(870);
  await page.screenshot({
    path: info.outputPath("selected-front-right-door-open.jpg"),
    type: "jpeg",
  });
  await inspectorAction.click();
  await expect(stageAction).toHaveText("Open · Front right door");
  await expect.poll(digest).toBe(closed);
  expect(await count()).toBe(builds);

  await page.getByLabel("Mesh LOD", { exact: true }).selectOption("mid");
  await expect(page.getByLabel("Mesh LOD", { exact: true })).toHaveValue("mid");
  await expect.poll(count).toBe(builds + 1);
  await ready();
  await expect(inspect).toHaveAttribute("data-part", "rightFrontDoor");
  await expect(stageAction).toHaveText("Open · Front right door");
});
