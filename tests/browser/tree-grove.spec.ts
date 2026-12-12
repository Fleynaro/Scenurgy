import { fileURLToPath } from "node:url";
import { test, expect } from "@playwright/test";
import { build } from "vite";
import type {} from "./tree-grove-scene";

/** Keep review lighting and scatter out of the client. Both profiles use a
 * single in-memory review entry; no optimizer graph or test page is shipped. */
test("mixed mature grove renders a fixed survey with real WebGL2 stock instancing", async ({
  page,
}, info) => {
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.context().addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  const entry = fileURLToPath(new URL("./tree-grove-scene.ts", import.meta.url));
  const module = await build({
    configFile: false,
    logLevel: "error",
    build: {
      write: false,
      target: "es2022",
      minify: false,
      lib: { entry, formats: ["es"], fileName: "grove" },
      rollupOptions: { output: { inlineDynamicImports: true } },
    },
  });
  let source: string | undefined;
  for (const part of Array.isArray(module) ? module : [module])
    if ("output" in part)
      for (const file of part.output) if (file.type === "chunk" && file.isEntry) source = file.code;
  if (!source) throw Error("Missing browser entry");
  const body = source;
  await page.route("**/__grove.js", (r) => r.fulfill({ contentType: "text/javascript", body }));
  await page.route("**/__grove", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: '<!doctype html><style>*{margin:0}canvas{width:1152px;height:704px;display:block}</style><canvas width="1152" height="704"></canvas><script type="module" src="/__grove.js"></script>',
    }),
  );
  await page.goto("/__grove");
  const stock = await page.evaluate(async () => (await window.treeGrove).stock);
  expect(stock.count).toBeGreaterThan(300);
  expect(stock.draws).toBeLessThanOrEqual(25);
  expect(stock.triangles).toBeLessThan(200000);
  const poses = [];
  for (const view of ["treeLine", "understory", "overview"] as const) {
    const { submitted, instancedTriangles, png } = await page.evaluate(
      async (k) => (await window.treeGrove).capture(k),
      view,
    );
    expect(submitted).toBeGreaterThan(0);
    expect(instancedTriangles).toBeGreaterThan(0);
    const image = Buffer.from(png.substring(png.indexOf(",") + 1), "base64");
    expect(image.byteLength).toBeGreaterThan(18000);
    await info.attach(view + ".png", { body: image, contentType: "image/png" });
    poses.push({ view, submitted, instancedTriangles });
  }
  await info.attach("grove.json", {
    body: JSON.stringify({ stock, poses }),
    contentType: "application/json",
  });
  await page.evaluate(async () => {
    (await window.treeGrove).close();
  });
});
