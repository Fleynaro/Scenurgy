import { test, expect } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import type { HouseReviewView } from "./river-house-review-scene";

/** The isolated scene is not shipped in player or Studio. On the production preview serve a real
 * optimized ES module to Chromium (including split shaders); the dev profile loads its native TS.
 * @param entry - Absolute file name of the independently controlled camera/scene fixture.
 * @returns One executable ES module that uses the installed release packages, not replacements. */
async function compiledReview(entry: string): Promise<string> {
  const result = await build({
    configFile: false,
    logLevel: "error",
    build: {
      write: false,
      target: "es2022",
      minify: false,
      lib: { entry, formats: ["es"], fileName: "house-review" },
      rollupOptions: { output: { inlineDynamicImports: true } },
    },
  });
  for (const out of Array.isArray(result) ? result : [result])
    if ("output" in out)
      for (const chunk of out.output)
        if (chunk.type === "chunk" && chunk.isEntry) return chunk.code;
  throw new Error("Could not assemble river house review fixture");
}

test("cold river house renders a measured doorway and the actual attached approach", async ({
  page,
}, info) => {
  const entry = fileURLToPath(new URL("./river-house-review-scene.ts", import.meta.url));
  const production = info.project.name === "chromium-production";
  const script = production ? "/__river_house_review.js" : "/@fs/" + entry;
  if (production) {
    const body = await compiledReview(entry);
    await page.route("**/__river_house_review.js", (route) =>
      route.fulfill({ contentType: "text/javascript", body }),
    );
  }
  await page.route("**/__river_house_review", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<!doctype html><meta charset="utf-8"><title>River house inspection</title>
    <style>*{margin:0}canvas{display:block;width:840px;height:520px}</style><canvas width="840" height="520"></canvas><script type="module" src="${script}"></script>`,
    }),
  );
  await page.goto("/__river_house_review");
  await page.waitForFunction(() => typeof window.openRiverHouseReview === "function");
  const reports = [];
  for (const [setback, expectedPair] of [
    [20, "b"],
    [8, "a"],
  ] as const) {
    const report = await page.evaluate(async (request) => {
      window.activeRiverHouseReview = await window.openRiverHouseReview(request);
      return window.activeRiverHouseReview.report;
    }, setback);
    expect(report).toMatchObject({
      bindings: 5,
      revision: 1,
      pair: expectedPair,
      apertureOpen: true,
      exactUpload: true,
      pickedParts: ["jamb-north", "door-head", "floor"],
    });
    expect(report.witness).toMatch(/^[a-f0-9]{64}$/u);
    expect(report.triangles).toBeGreaterThan(30);
    expect(report.slots).toBe(4);
    // These distances came back from Babylon triangle hits, not from the planning layer.
    // 0.35 m admits solidity/visible trim around the opening but cannot reach the opposite wall.
    for (const hit of [report.jambX, report.lintelX]) {
      expect(hit).toBeDefined();
      expect(hit).toBeGreaterThanOrEqual(report.west - 0.35);
      expect(hit).toBeLessThanOrEqual(report.west + 0.35);
    }
    expect(report.interiorY).toBeCloseTo(report.floor, 4);
    expect(report.approachGroundY).toBeCloseTo(report.floor, 4);
    const views: readonly HouseReviewView[] =
      expectedPair === "b"
        ? ["Site", "Perspective", "Entrance", "West", "North", "East", "South"]
        : ["Site"];
    for (const view of views) {
      const draws = await page.evaluate((name) => window.activeRiverHouseReview?.paint(name), view);
      expect(draws).toBeGreaterThan(3);
      const file = expectedPair + "-" + view.toLowerCase() + ".png";
      const png = await page.locator("canvas").screenshot({ path: info.outputPath(file) });
      await info.attach(file, { body: png, contentType: "image/png" });
    }
    const closed = await page.evaluate(() => {
      const r = window.activeRiverHouseReview?.close();
      delete window.activeRiverHouseReview;
      return r;
    });
    expect(closed).toEqual({ meshes: 0, materials: 0, multi: 0 });
    reports.push({ setback, views, report });
  }
  // The binding changed, so this certifies two *different* worlds, not screenshots of the same set.
  expect(new Set(reports.map((row) => row.report.witness)).size).toBe(2);
  await info.attach("cold-river-house.json", {
    body: JSON.stringify({ seed: 41017, reports }),
    contentType: "application/json",
  });
});
