import { test, expect } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import type { CrossingReview } from "./crossing-review-scene";

/** Preview cannot serve TypeScript. Bundle the *same* isolated review module in memory rather
 * than exposing a new production player page or substituting fake geometry for the cold result. */
async function previewModule(entry: string): Promise<string> {
  const result = await build({
    configFile: false,
    logLevel: "error",
    build: {
      write: false,
      target: "es2022",
      minify: false,
      lib: { entry, formats: ["es"], fileName: "crossing-review" },
      rollupOptions: { output: { inlineDynamicImports: true } },
    },
  });
  for (const out of Array.isArray(result) ? result : [result])
    if ("output" in out)
      for (const file of out.output) if (file.type === "chunk" && file.isEntry) return file.code;
  throw Error("Missing production crossing inspection");
}

test("one cold World.Generate crossing visibly joins two real streets over the passive river", async ({
  page,
}, info) => {
  const entry = fileURLToPath(new URL("./crossing-review-scene.ts", import.meta.url));
  const bundled = info.project.name === "chromium-production";
  const url = bundled ? "/__crossing_review.js" : "/@fs/" + entry;
  if (bundled) {
    const body = await previewModule(entry);
    await page.route("**/__crossing_review.js", (r) =>
      r.fulfill({ contentType: "text/javascript", body }),
    );
  }
  await page.route("**/__crossing_review", (r) =>
    r.fulfill({
      contentType: "text/html",
      body:
        '<!doctype html><meta charset="utf-8"><title>Cold river crossing</title><style>*{margin:0}canvas{display:block;width:900px;height:560px}</style><canvas width="900" height="560"></canvas><script type="module" src="' +
        url +
        '"></script>',
    }),
  );
  await page.goto("/__crossing_review");
  await page.waitForFunction(() => typeof window.openCrossingReview === "function");
  const report = await page.evaluate(async () => {
    window.activeCrossingReview = await window.openCrossingReview();
    return window.activeCrossingReview.report;
  });
  expect(report).toMatchObject({
    bindings: ["bridge", "east", "land", "river", "west"],
    batches: 1,
    receipts: 1,
    revision: 1,
    operations: [{ phase: "renderer.crossing.install", outcome: "ok", reason: "Installed" }],
    exactUpload: true,
    frame: { westX: 2, eastX: 30, centerZ: 32 },
    views: ["Site", "WestJoin", "EastJoin", "Upstream"],
  });
  expect(report.meshes.map((m) => [m.layer, m.draws])).toEqual([
    ["land", 1],
    ["river", 1],
    ["west", 1],
    ["bridge", 2],
    ["east", 1],
  ]);
  expect(report.meshes.every((m) => m.vertices > 0 && m.triangles > 0)).toBe(true);
  expect(report.witness).toMatch(/^[a-f0-9]{64}$/u);
  const { picks, frame } = report;
  // The first-hit owner must switch at both 31.25 mm seam offsets. A similarly colored
  // overlapping road cap, a remapped face, floating span or abbreviated approach fails here.
  const order = ["west", "west", "bridge", "bridge", "bridge", "bridge", "bridge", "east", "east"];
  expect(picks.path).toHaveLength(order.length);
  for (const [i, row] of picks.path.entries()) {
    expect(row).toHaveLength(3);
    for (const hit of row) {
      expect(hit.layer).toBe(order[i]);
      if (hit.layer === "bridge") expect(hit.part).toBe("deck");
      expect(hit.y).toBeCloseTo(frame.floor, 5);
    }
  }
  // Both banks and the riverbed really remain in the scene. Open water is the first contact
  // away from the bridge, but the ray directly above the same midspan centre already hit timber.
  expect(picks.under.layer).toBe("river");
  expect(picks.open.layer).toBe("river");
  expect(picks.bed.layer).toBe("land");
  expect(picks.open.y - picks.bed.y).toBeGreaterThan(0.5);
  expect(frame.floor - picks.under.y).toBeGreaterThan(1);
  expect(picks.dry.map((h) => h.layer)).toEqual(["land", "land"]);
  expect(picks.buriedSeats.map((h) => h.part)).toEqual(["west-abutment", "east-abutment"]);
  expect(picks.buriedSeats[0]?.x).toBeCloseTo(4, 5);
  expect(picks.buriedSeats[1]?.x).toBeCloseTo(28, 5);

  const frames: { view: string; eye: number; draws: number; colors: number }[] = [];
  for (const view of report.views) {
    const painted = await page.evaluate(async (v) => {
      if (!window.activeCrossingReview) throw Error("Crossing closed before capture");
      return window.activeCrossingReview.paint(v);
    }, view);
    if (view.endsWith("Join")) expect(painted.eye).toBeCloseTo(1.55, 6);
    if (view === "WestJoin") expect(painted.roadRipple).toBeLessThanOrEqual(2);
    expect(painted.draws).toBeGreaterThan(0);
    expect(painted.colors).toBeGreaterThan(3);
    frames.push({ view, ...painted });
    const name = "crossing-" + view.toLowerCase() + ".png";
    const png = await page.locator("canvas").screenshot({ path: info.outputPath(name) });
    await info.attach(name, { body: png, contentType: "image/png" });
  }
  const final = await page.evaluate(() => {
    const lease: CrossingReview | undefined = window.activeCrossingReview;
    if (!lease) throw Error("Crossing review unavailable at release");
    const probes = lease.read(),
      retired = lease.close();
    delete window.activeCrossingReview;
    return { probes, retired };
  });
  // Changing the camera never hides, moves or disposes geometry. Resource retirement restores
  // exactly the host's starting budgets, including when a diagnostic exporter was unavailable.
  expect(final.probes).toEqual(picks);
  expect(final.retired).toEqual({ meshes: 0, materials: 0, tables: 0 });
  await info.attach("cold-crossing.json", {
    contentType: "application/json",
    body: JSON.stringify({ seed: 41017, report, frames }),
  });
});
