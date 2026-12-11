import { expect, test } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { build } from "vite";

/** Run an isolated same-origin Babylon venue. The optimized pack and renderer are the ones
 * in the checkout. No local Development Studio state, screenshot baseline or WebGL mocks enter it. */
const entry = fileURLToPath(new URL("./circulation-review-scene.ts", import.meta.url));
let source: string | undefined;
test.beforeAll(async () => {
  const result = await build({
    configFile: false,
    logLevel: "error",
    build: {
      write: false,
      target: "es2022",
      minify: false,
      lib: {
        entry,
        formats: ["es"],
      },
      rollupOptions: { output: { inlineDynamicImports: true } },
    },
  });
  for (const out of Array.isArray(result) ? result : [result])
    if ("output" in out)
      for (const item of out.output) if (item.type === "chunk" && item.isEntry) source = item.code;
});
test("renders occupied-world circulation and ray-picks its four separately committed roles", async ({
  page,
}, info) => {
  const compiled = source;
  if (!compiled) throw Error("Missing circulation review bundle");
  const base = "http://127.0.0.1:42831/circulation-review";
  await page.route(base + ".js", (route) =>
    route.fulfill({ contentType: "text/javascript", body: compiled }),
  );
  await page.route(base, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: '<!doctype html><meta charset="utf-8"><title>Retained circulation</title><style>*{margin:0}canvas{display:block;width:840px;height:504px}</style><canvas width="840" height="504"></canvas><script type="module" src="/circulation-review.js"></script>',
    }),
  );
  await page.goto(base);
  await page.waitForFunction(() => Reflect.has(window, "circulationInspection"));
  const metrics = await page.evaluate(async () => (await window.circulationInspection).report);
  expect(metrics, JSON.stringify(metrics)).toMatchObject({
    revision: 3,
    parts: 4,
    relations: 2,
    water: "water.0",
  });
  for (const k of ["road", "shell", "flight", "deck"] as const)
    expect(metrics[k]?.split("/")[0]).toBe(
      metrics[(k + "Role") as "roadRole" | "shellRole" | "flightRole" | "deckRole"],
    );
  expect(metrics.drawn.triangles).toBeGreaterThan(100);
  for (const v of ["overview", "doorway", "staircase", "crossing"] as const) {
    await page.evaluate(async (name) => {
      (await window.circulationInspection).paint(name);
    }, v);
    const file = v + ".png",
      bytes = await page.locator("canvas").screenshot({ path: info.outputPath(file) });
    await info.attach(file, { body: bytes, contentType: "image/png" });
  }
  expect(await page.evaluate(async () => (await window.circulationInspection).close())).toBe(0);
  await info.attach("circulation.json", {
    body: JSON.stringify(metrics, null, 2),
    contentType: "application/json",
  });
});
