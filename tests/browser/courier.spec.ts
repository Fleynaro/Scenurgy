import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

const cameras = ["Perspective", "Front", "Back", "Left", "Right"] as const;

/** @param page - Studio after the front camera paint barrier. @param appearance - Approved hull finish. @returns Observed exact part and slot binding. */
async function hullHit(page: Page, appearance: string): Promise<unknown> {
  const viewport = page.getByLabel("Generated courier preview");
  const box = await viewport.boundingBox();
  if (box === null) throw new Error("Courier viewport unavailable");
  // The nose occupies the centerline of the authored scene just below
  // its center height. This ray excludes the raised offset canopy.
  await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.51);
  const diagnostics = page.getByLabel("Probe diagnostics");
  await expect(diagnostics).toContainText('"part":"hull"');
  const value: unknown = JSON.parse((await diagnostics.textContent()) ?? "null");
  expect(value).toMatchObject({
    part: "hull",
    type: "atlas:Hull",
    slot: "hull.finish",
    appearance,
    ancestors: [],
  });
  return value;
}

test("Studio reviews the pinned original Atlas courier with unchanged hull semantics across LOD", async ({
  page,
  browser,
}, testInfo) => {
  await page.goto("/studio.html");
  await page.getByLabel("Preview object").selectOption("courier");
  const open = page.getByRole("button", { name: "Open isolated preview" });
  const status = page.getByRole("status", { name: "Courier preview status" });
  const viewport = page.getByLabel("Generated courier preview");
  const camera = page.getByLabel("Camera view");
  const release = page.getByRole("button", { name: "Release probe resources" });
  const report = [];
  for (const livery of ["survey", "rescue"] as const) {
    await page.getByLabel("Livery").selectOption(livery);
    await open.click();
    await expect(status).toHaveText(/Courier preview (ready|failed)/, { timeout: 45_000 });
    await expect(status).toHaveText("Courier preview ready");
    await expect(status).toHaveAttribute("data-parts", "13");
    await expect(status).toHaveAttribute("data-triangles", "1356");
    expect(page.workers()).toHaveLength(1);
    const figures: string[] = [];
    let hit: unknown;
    for (const view of cameras) {
      await camera.selectOption(view);
      await expect(status).toHaveAttribute("data-view", view);
      const name = livery + "-" + view.toLowerCase() + ".png";
      const body = await viewport.screenshot({ path: testInfo.outputPath(name) });
      await testInfo.attach(name, { body, contentType: "image/png" });
      figures.push(name);
      if (view === "Front") hit = await hullHit(page, "atlas:" + livery + "Enamel");
    }
    report.push({ livery, recipe: await status.getAttribute("data-recipe"), hit, figures });
    await release.click();
    await expect.poll(() => page.workers().length).toBe(0);
  }
  const exact = report.at(-1);
  if (exact === undefined) throw new Error("Expected rescue review result");
  await page.getByLabel("Geometry level").selectOption("1");
  await open.click();
  await expect(status).toHaveText("Courier preview ready");
  await expect(status).toHaveAttribute("data-parts", "13");
  await expect(status).toHaveAttribute("data-triangles", "540");
  expect(await status.getAttribute("data-recipe")).toBe(exact.recipe);
  const far = await viewport.screenshot({ path: testInfo.outputPath("rescue-far.png") });
  await testInfo.attach("rescue-far", { body: far, contentType: "image/png" });
  await camera.selectOption("Front");
  await expect(status).toHaveAttribute("data-view", "Front");
  const hit = await hullHit(page, "atlas:rescueEnamel");
  await release.click();
  await expect.poll(() => page.workers().length).toBe(0);
  await testInfo.attach("courier-report", {
    body: JSON.stringify(
      {
        schemaVersion: 1,
        profile: testInfo.project.name,
        chromium: browser.version(),
        viewport: page.viewportSize(),
        variants: report,
        far: { recipe: exact.recipe, hit, image: "rescue-far.png", triangles: 540 },
      },
      null,
      2,
    ),
    contentType: "application/json",
  });
});
