import { expect, test } from "@playwright/test";

/** Exercise the real Models controls and save actual Windows Babylon frames.
 * A missing either-room witness, unloaded gallery worker or failed material
 * graph is an error; an isolated room rendered in space is not evidence. */
test("Imperial Star Destroyer exposes both ventral MB2 interiors in one resident ship", async ({
  page,
}, info) => {
  test.setTimeout(180000);
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await page.setViewportSize({ width: 1550, height: 940 });
  await page.goto("/models.html?model=star-wars%2Fstar-destroyer");
  const canvas = page.getByLabel("3D model"),
    cameras = page.getByLabel("Camera locations", { exact: true });
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 90000 });
  await page.getByLabel("Rendering quality", { exact: true }).selectOption("hd");
  const views = page.getByLabel("Camera angle", { exact: true });
  await views.selectOption("bottom");
  await canvas.screenshot({ path: info.outputPath("imperial-underside.png") });
  for (const id of [
    "mb2-hangar-pair",
    "mb2-hangar-port",
    "mb2-hangar-starboard",
    "mb2-port-threshold",
    "mb2-port-wall",
  ]) {
    await cameras.selectOption(id);
    await expect(canvas).toHaveAttribute("data-camera-location", id, { timeout: 20000 });
    await expect(canvas).toHaveAttribute("data-ready", "true");
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    await canvas.screenshot({ path: info.outputPath(id + ".png") });
    // Ship the same action frame without the model-browser chrome.
    const save = page.waitForEvent("download");
    await page.getByRole("button", { name: "Save PNG", exact: true }).click();
    await (await save).saveAs(info.outputPath(id + "-scene.png"));
    if (id === "mb2-hangar-pair")
      await page.screenshot({ path: info.outputPath("imperial-models.png") });
  }
  expect(errors).toEqual([]);
});
