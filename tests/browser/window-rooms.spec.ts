import { expect, test } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import type { inspectWindows } from "./window-rooms-fixture";

/** WebGL gate for the real Babylon plugin used by the gallery, driving and
 * Vector. Bundle the test-only canvas in memory; never add a public route. */
test("separates facade uses without new meshes or per-room render targets", async ({
  page,
}, info) => {
  const entry = fileURLToPath(new URL("./window-rooms-fixture.ts", import.meta.url));
  const output = await build({
    configFile: false,
    logLevel: "error",
    build: {
      write: false,
      target: "es2022",
      minify: false,
      lib: { entry, formats: ["es"], fileName: "windows" },
      rollupOptions: { output: { inlineDynamicImports: true } },
    },
  });
  const chunks = (Array.isArray(output) ? output : [output]).flatMap((r) =>
    "output" in r ? r.output : [],
  );
  const module = chunks.find((c) => c.type === "chunk" && c.isEntry);
  if (module?.type !== "chunk") throw Error("Missing material fixture");
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  await page.route("**/__rooms.mjs", (r) =>
    r.fulfill({ contentType: "text/javascript", body: module.code }),
  );
  await page.route("**/__rooms", (r) =>
    r.fulfill({ contentType: "text/html", body: "<!doctype html><title>Room study</title>" }),
  );
  await page.goto("/__rooms");
  const result = await page.evaluate(async (path) => {
    const demo = (await import(/* @vite-ignore */ path)) as {
      inspectWindows: typeof inspectWindows;
    };
    return demo.inspectWindows();
  }, "/__rooms.mjs");
  for (const name of ["day", "evening"] as const) {
    await info.attach(name, {
      body: Buffer.from(result[name].slice("data:image/jpeg;base64,".length), "base64"),
      contentType: "image/jpeg",
    });
  }
  expect(result.meshes).toBe(1);
  expect(result.indices).toBe(432);
  expect(result.standard).toBe(0);
  expect(result.changed).toBeGreaterThan(0.1);
  expect(result.restored).toBe(0);
  expect(result.relit).toBeGreaterThan(0.1);
});
