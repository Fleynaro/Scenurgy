import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
});

// selectOption() emits input and change back-to-back inside one script. Native
// selection lets React flush discrete input updates *before* the change event.
test("native detail selection reaches the worker in manual and live previews", async ({
  page,
}, info) => {
  await page.goto("/models.html?model=buildings%2Fapartments");
  const canvas = page.getByLabel("3D model");
  const detail = page.getByLabel("Geometry detail");
  const status = page.locator(".stage-info");
  const live = page.getByLabel("Live update");
  const rendered = async (name: string) => {
    await expect(status).toContainText("triangles", { timeout: 30000 });
    await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30000 });
    const count = Number(await status.getAttribute("data-triangles"));
    expect(count).toBeGreaterThan(0);
    await detail.scrollIntoViewIfNeeded();
    const path = info.outputPath(name + ".png");
    await page.screenshot({ path });
    await info.attach(name + ": " + String(count) + " triangles", {
      path,
      contentType: "image/png",
    });
    return count;
  };
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30000 });
  await expect(live).not.toBeChecked();
  await expect(page.getByLabel("Preset", { exact: true }).locator("option:checked")).toHaveText(
    "Amber Avenue",
  );
  await page.getByLabel("Parameter group").selectOption("Representation");
  await expect(detail).toHaveValue("near");
  const near = await rendered("near");
  await detail.press("ArrowDown");
  await expect(detail).toHaveValue("mid");
  await expect(status).toContainText("Draft not applied");
  await expect(status).toHaveAttribute("data-triangles", String(near));
  await page.getByRole("button", { name: "Regenerate", exact: true }).click();
  const mid = await rendered("mid");
  expect(mid).toBeLessThan(near);
  await live.check();
  await detail.press("End");
  await expect(detail).toHaveValue("far");
  await expect(status).not.toHaveAttribute("data-triangles", String(mid), { timeout: 30000 });
  const far = await rendered("far");
  expect(far).toBeLessThan(mid);
  await detail.press("Home");
  await expect(detail).toHaveValue("near");
  await expect(status).toHaveAttribute("data-triangles", String(near), { timeout: 30000 });
});

test("viewport LOD rebuilds the resident without submitting unrelated draft fields", async ({
  page,
}, info) => {
  // Observe, but do not replace, the real worker requests.
  await page.addInitScript(() => {
    const post = Object.getOwnPropertyDescriptor(Worker.prototype, "postMessage")
      ?.value as Worker["postMessage"];
    Worker.prototype.postMessage = new Proxy(post, {
      apply(original, worker, args: unknown[]) {
        const task = args[0];
        if (task && typeof task === "object" && "kind" in task && task.kind === "build") {
          const values = Reflect.get(task, "values") as Record<string, unknown>;
          performance.mark("lod-build", { detail: { lod: values.lod, seed: values.seed } });
        }
        Reflect.apply(original, worker, args);
      },
    });
  });
  await page.goto("/models.html?model=buildings%2Fapartments");
  const canvas = page.getByLabel("3D model");
  const toolbar = page.getByLabel("Mesh LOD", { exact: true });
  const inspector = page.getByLabel("Geometry detail");
  const seed = page.getByLabel("Variation seed value", { exact: true });
  const status = page.locator(".stage-info");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30000 });
  await expect(toolbar).toHaveValue("near");
  const residentTriangles = Number(await status.getAttribute("data-triangles"));
  const initialSeed = Number(await seed.inputValue());
  const draftSeed = initialSeed === 21255 ? 21256 : 21255;
  await expect(page.getByLabel("Live update")).not.toBeChecked();
  await seed.fill(String(draftSeed));
  await seed.press("Enter");
  await expect(status).toHaveText("Draft not applied");
  await button("Inspect").click();
  const canvasNode = await canvas.elementHandle();
  await toolbar.press("ArrowDown");
  await expect(toolbar).toHaveValue("mid");
  await expect
    .poll(async () => Number(await status.getAttribute("data-triangles")), { timeout: 30000 })
    .toBeLessThan(residentTriangles);
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30000 });
  expect(await canvasNode?.evaluate((node) => node.isConnected)).toBe(true);
  await expect(button("Inspect")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("Rendering quality", { exact: true })).toHaveValue("standard");
  expect(
    await page.evaluate(() =>
      performance.getEntriesByName("lod-build").map((entry) => {
        const detail: unknown = (entry as PerformanceMark).detail;
        return detail;
      }),
    ),
  ).toEqual([
    { lod: "near", seed: initialSeed },
    { lod: "mid", seed: initialSeed },
  ]);
  await button("Parameters").click();
  await expect(inspector).toHaveValue("mid");
  await expect(seed).toHaveValue(String(draftSeed));
  await expect(status).toHaveText("Draft not applied");
  await page.screenshot({ path: info.outputPath("toolbar-draft.png") });
});

test("the spindle-chair toolbar exposes the three provider mesh levels", async ({ page }) => {
  await page.goto("/models.html?model=furniture%2Fspindle-chair");
  const canvas = page.getByLabel("3D model");
  const toolbar = page.getByLabel("Mesh LOD", { exact: true });
  const status = page.locator(".stage-info");
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30000 });
  await expect(toolbar.locator("option")).toHaveText(["near", "mid", "far"]);
  const triangles = Number(await status.getAttribute("data-triangles"));
  await page.getByLabel("Live update").uncheck();
  await toolbar.press("End");
  await expect(toolbar).toHaveValue("far");
  await expect
    .poll(async () => Number(await status.getAttribute("data-triangles")), { timeout: 30000 })
    .toBeLessThan(triangles);
  await expect(page.getByLabel("Geometry detail")).toHaveValue("far");
});

test("single-detail cards expose no fake levels and keep the toolbar usable on narrow screens", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 390, height: 810 });
  await page.goto("/models.html?model=nature%2Fsubtractive-volume");
  const canvas = page.getByLabel("3D model");
  const toolbar = page.getByLabel("Mesh LOD", { exact: true });
  const quality = page.getByLabel("Rendering quality", { exact: true });
  const flight = page.getByRole("button", { name: "Flight mode", exact: true });
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30000 });
  await expect(toolbar).toBeDisabled();
  await expect(toolbar.locator("option")).toHaveText(["Single detail"]);
  await expect(flight).toBeEnabled();
  for (const control of [quality, toolbar, flight]) {
    await expect(control).toBeVisible();
    const box = await control.boundingBox();
    expect(box && box.x >= 0 && box.x + box.width <= 390).toBe(true);
  }
  await quality.selectOption("hd");
  await expect(canvas).toHaveAttribute("data-quality", "hd");
  await page.screenshot({ path: info.outputPath("toolbar-single-detail-mobile.png") });
});

test("viewport LOD retargets the retained Motion cursor", async ({ page }) => {
  await page.goto("/models.html?model=characters-deprecated%2Fhuman&motion=1");
  const cursor = page.getByLabel("Motion timeline", { exact: true });
  const status = page.locator(".stage-info");
  const toolbar = page.getByLabel("Mesh LOD", { exact: true });
  await expect(cursor).toBeVisible({ timeout: 30000 });
  await expect(toolbar).toHaveValue("near");
  await page.getByRole("button", { name: "Forward one second", exact: true }).click();
  await expect(cursor).toHaveValue("1");
  const near = Number(await status.getAttribute("data-triangles"));
  await toolbar.press("ArrowDown");
  await expect
    .poll(async () => Number(await status.getAttribute("data-triangles")), { timeout: 30000 })
    .toBeLessThan(near);
  await expect(cursor).toHaveValue("1");
  await expect(page.locator("main.model-viewer")).toHaveAttribute("data-motion", "true");
});

test("viewport LOD targets the body while an Outfit piece is selected", async ({ page }) => {
  await page.goto("/models.html?model=wardrobe-deprecated%2Fwear-wardrobe-backpack");
  const status = page.locator(".stage-info");
  await expect(status).toContainText("triangles", { timeout: 30000 });
  const panel = page.getByRole("button", { name: "Outfit", exact: true });
  const toolbar = page.getByLabel("Mesh LOD", { exact: true });
  const dye = page.getByLabel("Canvas hex", { exact: true });
  await page.getByLabel("Live update").uncheck();
  const prior = await dye.inputValue();
  const near = Number(await status.getAttribute("data-triangles"));
  await toolbar.press("ArrowDown");
  await expect(toolbar).toHaveValue("mid");
  await expect
    .poll(async () => Number(await status.getAttribute("data-triangles")), { timeout: 30000 })
    .toBeLessThan(near);
  await expect(panel).toHaveAttribute("aria-pressed", "true");
  await expect(dye).toHaveValue(prior);
});

test("a native non-LOD choice is one undoable edit in another pack", async ({ page }) => {
  await page.goto("/models.html?model=nature%2Fsubtractive-volume");
  await expect(page.getByLabel("3D model")).toHaveAttribute("data-ready", "true", {
    timeout: 30000,
  });
  const excavation = page.getByLabel("Excavation");
  await page.getByLabel("Live update").uncheck();
  await expect(excavation).toHaveValue("tunnel");
  await excavation.press("ArrowDown");
  await expect(excavation).toHaveValue("alcove");
  await expect(page.locator(".stage-info")).toHaveText("Draft not applied");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(excavation).toHaveValue("tunnel");
  await expect(page.getByRole("button", { name: "Undo", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await expect(excavation).toHaveValue("alcove");
});
