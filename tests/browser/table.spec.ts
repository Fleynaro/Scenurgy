import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

const cameras = ["Perspective", "Front", "Back", "Left", "Right"] as const;

/**
 * @param page - Table preview after it has painted the front camera.
 * @param wood - Actual selected material treatment.
 * @returns Semantic hit on the real tabletop triangles.
 */
async function topHit(page: Page, wood: "oak" | "walnut"): Promise<unknown> {
  const viewport = page.getByLabel("Generated table preview");
  const box = await viewport.boundingBox();
  if (box === null) throw new Error("Table viewport unavailable");
  // The front camera at the default 1.48 m width spans 1.835 m
  // vertically. At 30.5% from the top the ray lies on the front lip
  // just below the finished 0.76 m tabletop.
  await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.305);
  const report = page.getByLabel("Probe diagnostics");
  await expect(report).toContainText('"part":"top"');
  const result: unknown = JSON.parse((await report.textContent()) ?? "null");
  expect(result).toMatchObject({
    part: "top",
    type: "interior:Tabletop",
    slot: "top.finish",
    appearance: "interior:" + wood + "Oil",
    // Same named oak as the independent chair provider; the actual bound
    // Babylon values must agree even though the recipe and part IDs differ.
    surface: {
      linearAlbedo: (wood === "oak"
        ? [0.4125426135, 0.1714411007, 0.0578054302]
        : [0.1620293756, 0.0595112382, 0.0273208916]
      ).map((value) => expect.closeTo(value, 6)),
      roughness: wood === "oak" ? 0.44 : 0.46,
      metallic: 0,
    },
    ports: ["place", "topLoad"],
    ancestors: [],
  });
  return result;
}

test("Studio reviews distinct joinery table families and far tabletop attribution", async ({
  page,
  browser,
}, testInfo) => {
  await page.goto("/studio.html");
  await page.getByLabel("Preview object").selectOption("table");
  const open = page.getByRole("button", { name: "Open isolated preview" });
  const status = page.getByRole("status", { name: "Table preview status" });
  const camera = page.getByLabel("Camera view");
  const viewport = page.getByLabel("Generated table preview");
  const release = page.getByRole("button", { name: "Release probe resources" });
  const report = [];
  for (const [style, wood, parts] of [
    ["apron", "oak", 9],
    ["trestle", "walnut", 8],
  ] as const) {
    await page.getByLabel("Construction").selectOption(style);
    await page.getByLabel("Wood").selectOption(wood);
    await open.click();
    await expect(status).toHaveText(/Table preview (ready|failed)/, { timeout: 45_000 });
    await expect(status).toHaveText("Table preview ready");
    await expect(status).toHaveAttribute("data-recipe", /^[a-f0-9]{64}$/u);
    await expect(status).toHaveAttribute("data-parts", String(parts));
    await expect(status).toHaveAttribute("data-triangles", String(parts * 588));
    expect(page.workers()).toHaveLength(1);
    const figures: string[] = [];
    let hit: unknown;
    for (const view of cameras) {
      await camera.selectOption(view);
      await expect(status).toHaveAttribute("data-view", view);
      const name = `${style}-${view.toLowerCase()}.png`;
      const png = await viewport.screenshot({ path: testInfo.outputPath(name) });
      await testInfo.attach(name, { body: png, contentType: "image/png" });
      figures.push(name);
      if (view === "Front") hit = await topHit(page, wood);
    }
    report.push({
      style,
      wood,
      parts,
      recipe: await status.getAttribute("data-recipe"),
      figures,
      hit,
    });
    await release.click();
    await expect.poll(() => page.workers().length).toBe(0);
  }
  // Re-materialize the same trestle preparation with fewer triangles.
  // The real top slot must survive this change in tessellation.
  const last = report.at(-1);
  if (last === undefined) throw new Error("Trestle evidence unavailable");
  await page.getByLabel("Geometry level").selectOption("1");
  await open.click();
  await expect(status).toHaveText("Table preview ready");
  expect(await status.getAttribute("data-recipe")).toBe(last.recipe);
  await expect(status).toHaveAttribute("data-triangles", "96");
  const nearPerspective = await viewport.screenshot({
    path: testInfo.outputPath("trestle-far.png"),
  });
  await testInfo.attach("trestle-far", { body: nearPerspective, contentType: "image/png" });
  await camera.selectOption("Front");
  await expect(status).toHaveAttribute("data-view", "Front");
  const farHit = await topHit(page, "walnut");
  await release.click();
  await expect.poll(() => page.workers().length).toBe(0);
  await testInfo.attach("table-report", {
    body: JSON.stringify(
      {
        schemaVersion: 1,
        seed: 1729,
        profile: testInfo.project.name,
        chromium: browser.version(),
        viewport: page.viewportSize(),
        report,
        far: { recipe: last.recipe, hit: farHit, triangles: 96, figure: "trestle-far.png" },
      },
      null,
      2,
    ),
    contentType: "application/json",
  });
});
