import { expect, test } from "./render-test";

test("Star Wars → Characters opens one rigged Ahsoka and retains motion through LOD", async ({
  page,
}, info) => {
  test.setTimeout(240_000);
  await page.goto("/models.html");
  const field = (name: string) => page.getByLabel(name, { exact: true });
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await field("Asset pack").selectOption("star-wars");
  await button("Characters").click();
  const card = page.getByRole("link", { name: "Ahsoka Tano", exact: true });
  await expect(card).toHaveCount(1, { timeout: 35000 });
  await expect(card).toHaveAttribute("href", "/models.html?model=star-wars%2Fahsoka-tano");
  await card.click();
  await expect(page.getByRole("heading", { name: "Ahsoka Tano", exact: true })).toBeVisible({
    timeout: 30000,
  });
  const stage = page.locator(".stage-info"),
    canvas = field("3D model");
  /** Count only the worker result installed by the real preview. */
  async function ready() {
    await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 75000 });
    await expect(stage).toContainText("triangles");
    const count = Number(await stage.getAttribute("data-triangles"));
    expect(count).toBeGreaterThan(0);
    return count;
  }
  /** @param label - Reproducible view in the Playwright report.
   * Capture the native canvas after the editor has applied the pose. */
  async function frame(label: string) {
    const download = page.waitForEvent("download");
    await button("Save PNG").click();
    const path = info.outputPath(label + ".png");
    await (await download).saveAs(path);
    await info.attach(label, { path, contentType: "image/png" });
  }
  const near = await ready();
  await frame("rest");
  await field("Camera locations").selectOption("portrait");
  await frame("portrait");
  await field("Camera locations").selectOption("profile");
  await frame("profile");
  await field("Camera locations").selectOption("three-quarter");
  await button("Animate").click();
  const clip = field("Animation clip"),
    progress = field("Animation progress");
  await expect(clip).toHaveValue("");
  for (const [id, pct] of [
    ["walk", "44"],
    ["run", "14"],
    ["nod", "25"],
  ] as const) {
    await clip.selectOption(id);
    await button("Pause animation").click();
    await progress.fill(pct);
    await expect(progress).toHaveValue(pct);
    await frame(id);
  }
  await button("Parameters").click();
  let previous = near;
  for (const lod of ["mid", "far"]) {
    await field("Mesh LOD").selectOption(lod);

    await expect
      .poll(async () => Number(await stage.getAttribute("data-triangles")) || Infinity, {
        timeout: 40000,
      })
      .toBeLessThan(previous);
    previous = await ready();
    await frame(lod);
  }
  await button("Animate").click();
  await expect(clip).toHaveValue("nod");
  await expect(progress).toHaveValue("25");
});
