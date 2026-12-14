import { test, expect } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import type { HallReview } from "./hall-review-scene";

/** Compile the exact same isolated source for the production browser. The player bundle does not
 * gain a test-only endpoint or an imported scene simply to make a screenshot.
 * @param entry - Absolute entry in the independent browser test venue.
 * @returns The self-contained ES module including PBR and clipping shader imports. */
async function compiledReview(entry: string): Promise<string> {
  const result = await build({
    configFile: false,
    logLevel: "error",
    build: {
      write: false,
      target: "es2022",
      minify: false,
      lib: { entry, formats: ["es"], fileName: "hall-review" },
      rollupOptions: { output: { inlineDynamicImports: true } },
    },
  });
  for (const artifact of Array.isArray(result) ? result : [result])
    if ("output" in artifact)
      for (const chunk of artifact.output)
        if (chunk.type === "chunk" && chunk.isEntry) return chunk.code;
  throw Error("Could not assemble the hall inspection");
}

test("cold two-storey hall exposes the actual stair flight and upper landing", async ({
  page,
}, info) => {
  const entry = fileURLToPath(new URL("./hall-review-scene.ts", import.meta.url));
  const bundled = info.project.name === "chromium-production";
  const script = bundled ? "/__hall_review.js" : "/@fs/" + entry;
  if (bundled) {
    const body = await compiledReview(entry);
    await page.route("**/__hall_review.js", (route) =>
      route.fulfill({ contentType: "text/javascript", body }),
    );
  }
  await page.route("**/__hall_review", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<!doctype html><meta charset="utf-8"><title>Two-storey hall inspection</title>
      <style>*{margin:0}canvas{display:block;width:900px;height:560px}</style><canvas width="900" height="560"></canvas><script type="module" src="${script}"></script>`,
    }),
  );
  await page.goto("/__hall_review");
  await page.waitForFunction(() => typeof window.openHallReview === "function");
  const report = await page.evaluate(async () => {
    window.activeHallReview = await window.openHallReview();
    return window.activeHallReview.report;
  });
  // Attributions below come from the Babylon triangle actually hit, NOT from the recipe or
  // collision descriptors. Both ends of the 3 m ascent must terminate on real floor triangles.
  expect(report).toMatchObject({
    bindings: ["apron", "hall", "stair"],
    revision: 1,
    exactUpload: true,
    apron: { layer: "exterior", part: "apron" },
    lower: { layer: "shell", part: "ground-floor" },
    upper: { layer: "shell", part: "upper-east" },
    join: [
      { layer: "stair", part: "upper-landing" },
      { layer: "shell", part: "upper-east" },
    ],
  });
  expect(report.witness).toMatch(/^[a-f0-9]{64}$/u);
  // Origin + t * rayDirection can accumulate sub-micrometre error even on an exactly level face.
  for (const hit of [report.apron, report.lower]) expect(hit.y).toBeCloseTo(0, 5);
  for (const hit of [report.upper, ...report.join]) expect(hit.y).toBeCloseTo(3, 5);
  expect(report.flight).toHaveLength(15);
  for (const [index, row] of report.flight.entries()) {
    expect(row).toHaveLength(3);
    for (const hit of row) {
      expect(hit.layer).toBe("stair");
      expect(hit.part).toBe("tread-" + String(index + 1).padStart(2, "0"));
      expect(hit.y).toBeCloseTo((index + 1) * 0.1875, 4);
    }
  }
  const frames: { view: string; draws: number; colors: number; clipped: boolean }[] = [];
  // Emit actual native canvas bytes, and preserve the stable camera name with each PNG. A small
  // black-frame guard is recorded alongside them; it cannot stand in for inspecting their content.
  expect(report.views).toEqual([
    "Exterior",
    "West",
    "North",
    "East",
    "South",
    "Foot",
    "UpperLanding",
    "Section",
    "WellPlan",
  ]);
  for (const view of report.views) {
    const frame = await page.evaluate(async (name) => {
      if (!window.activeHallReview) throw Error("Hall review closed before capture");
      return window.activeHallReview.paint(name);
    }, view);
    expect(frame.draws).toBeGreaterThan(0);
    expect(frame.colors).toBeGreaterThan(3);
    expect(frame.clipped).toBe(view === "Section" || view === "WellPlan");
    frames.push({ view, ...frame });
    const file = "hall-" + view.toLowerCase() + ".png";
    const png = await page.locator("canvas").screenshot({ path: info.outputPath(file) });
    await info.attach(file, { body: png, contentType: "image/png" });
  }
  const closed = await page.evaluate(async () => {
    const lease: HallReview | undefined = window.activeHallReview;
    if (!lease) throw Error("Hall review unavailable during release");
    // First disable the diagnostic plane again; then verify the normal scene still produces the
    // same picks and has no resources left after release. Cold World evidence must not be mutated.
    const reset = await lease.paint("Exterior"),
      support = lease.readSupport(),
      retired = lease.close();
    delete window.activeHallReview;
    return { reset, support, retired };
  });
  expect(closed.reset.clipped).toBe(false);
  expect(closed.support).toEqual({
    apron: report.apron,
    lower: report.lower,
    upper: report.upper,
    flight: report.flight,
    join: report.join,
  });
  expect(closed.retired).toEqual({ meshes: 0, materials: 0, tables: 0 });
  await info.attach("cold-hall.json", {
    body: JSON.stringify({ seed: 41017, report, frames }),
    contentType: "application/json",
  });
});
