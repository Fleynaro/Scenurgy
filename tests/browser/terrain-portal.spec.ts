import { expect, test } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import type { PortalView } from "./terrain-portal-review";

/** The test bundles the public pack + isolated Babylon viewport, not a second game entry point.
 * It uploads the same buffers as the native-contact fixture and checks actual triangle picks. */
test("inspects a real subtractive terrain mouth from exterior and underground", async ({
  page,
}, info) => {
  const result = await build({
    configFile: false,
    logLevel: "error",
    build: {
      write: false,
      target: "es2022",
      minify: false,
      lib: {
        entry: fileURLToPath(new URL("./terrain-portal-review.ts", import.meta.url)),
        formats: ["es"],
        fileName: "terrain-portal-review",
      },
      rollupOptions: { output: { inlineDynamicImports: true } },
    },
  });
  const outputs = Array.isArray(result) ? result : [result];
  let source: string | undefined;
  for (const output of outputs)
    if ("output" in output)
      for (const item of output.output)
        if (item.type === "chunk" && item.isEntry) source = item.code;
  if (!source) throw Error("No inspection module");
  // Babylon probes optional browser capabilities at startup; use a genuine same-origin page,
  // not an opaque about:blank realm. No render, physics, gamepad or WebGL methods are stubbed.
  const venue = "http://127.0.0.1:42831/volume-review";
  await page.route(venue + ".js", (route) =>
    route.fulfill({ contentType: "text/javascript", body: source }),
  );
  await page.route(venue, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: '<!doctype html><style>*{margin:0}canvas{display:block;width:640px;height:384px}</style><canvas width="640" height="384"></canvas><script type="module" src="/volume-review.js"></script>',
    }),
  );
  await page.goto(venue);
  await page.waitForFunction(() => Reflect.has(window, "volumeInspection"));
  const metrics = await page.evaluate(async () => (await window.volumeInspection).report);
  expect(metrics.backId).toBe("actual-rock");
  expect(metrics.backX).toBeCloseTo(7, 4);
  expect(metrics.roofY).toBeCloseTo(3, 4);
  expect(metrics.indices).toBe(metrics.faces * 6);
  for (const view of [
    "overview",
    "mouth",
    "inside",
    "west",
    "east",
    "north",
    "south",
  ] as const satisfies readonly PortalView[]) {
    await page.evaluate(async (v) => {
      (await window.volumeInspection).paint(v);
    }, view);
    const file = view + ".png",
      png = await page.locator("canvas").screenshot({ path: info.outputPath(file) });
    await info.attach(file, { body: png, contentType: "image/png" });
  }
  // The review venue supplies only domain inputs and canonical camera poses. A real native orbit
  // drag, not a test implementation of camera math, must change a rendered frame.
  await page.evaluate(async () => {
    (await window.volumeInspection).paint("overview");
  });
  const baseline = await page.locator("canvas").screenshot();
  await page.mouse.move(300, 175);
  await page.mouse.down();
  await page.mouse.move(382, 194, { steps: 6 });
  await page.mouse.up();
  await expect
    .poll(async () => (await page.locator("canvas").screenshot()).equals(baseline))
    .toBe(false);
  expect(await page.evaluate(async () => (await window.volumeInspection).close())).toBe(0);
});
