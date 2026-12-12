import { fileURLToPath } from "node:url";
import { test, expect } from "@playwright/test";
import { build } from "vite";
import type { TreeReview } from "./tree-review-scene";

/** The test-only venue never adds a debug endpoint or an unrelated camera to the delivered client. */
test("coarse evergreen uses real instanced draws and picks across six review views", async ({
  page,
}, info) => {
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.context().addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  const entry = fileURLToPath(new URL("./tree-review-scene.ts", import.meta.url));
  const production = info.project.name === "chromium-production";
  const script = production ? "/__tree-review.js" : "/@fs/" + entry;
  if (production) {
    const js = await build({
      configFile: false,
      logLevel: "error",
      build: {
        write: false,
        target: "es2022",
        minify: false,
        lib: {
          entry,
          formats: ["es"],
          fileName: "trees",
        },
        rollupOptions: { output: { inlineDynamicImports: true } },
      },
    });
    let module: string | undefined;
    for (const output of Array.isArray(js) ? js : [js])
      if ("output" in output)
        for (const item of output.output)
          if (item.type === "chunk" && item.isEntry) module = item.code;
    if (module === undefined) throw new Error("Failed to bundle tree review");
    const body = module;
    await page.route("**/__tree-review.js", (route) =>
      route.fulfill({ contentType: "text/javascript", body }),
    );
  }
  await page.route("**/__tree-review", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<!doctype html><style>*{margin:0}canvas{width:720px;height:480px;display:block}</style><canvas width="720" height="480"></canvas><script type="module" src="${script}"></script>`,
    }),
  );
  await page.goto("/__tree-review");
  await page.waitForFunction(() => typeof window.treeReview !== "undefined");
  const report = [];
  for (const view of ["Grove", "Perspective", "Front", "Back", "Left", "Right"] as const) {
    const r = await page.evaluate(
      async (name: Parameters<TreeReview["review"]>[0]) => (await window.treeReview).review(name),
      view,
    );
    if (view === "Grove") expect(r.sites).toBeGreaterThan(2);
    else expect(r.sites).toBe(1);
    // Counts originate at WebGL2.drawElementsInstanced, not from a proposed mesh budget.
    expect(r.draws).toEqual(
      expect.arrayContaining([
        { indices: 96, instances: r.sites },
        { indices: 288, instances: r.sites },
      ]),
    );
    expect(r.hit).toBe(true);
    expect(r.keyMatches).toBe(true);
    expect(r.hitPart).toMatch(/:crown$/u);
    const file = view.toLowerCase() + ".png",
      png = await page.locator("canvas").screenshot({ path: info.outputPath(file) });
    await info.attach(file, { body: png, contentType: "image/png" });
    report.push({ view, ...r });
  }
  const retired = await page.evaluate(async () => (await window.treeReview).close());
  expect(retired.meshes).toBe(0);
  await info.attach("tree-render.json", {
    contentType: "application/json",
    body: JSON.stringify({ seed: 41017, report, retired }),
  });
});
