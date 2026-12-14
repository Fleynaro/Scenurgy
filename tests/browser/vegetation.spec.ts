import { fileURLToPath } from "node:url";
import { test, expect } from "@playwright/test";
import { build } from "vite";

/**
 * Compile only this independent fixture when the production static server cannot serve a
 * test-only TypeScript entry. All imports resolve through the workspace's real package exports.
 * @returns In-memory production ES module; no test worker ships in the game client.
 */
async function compiledFixture(): Promise<string> {
  const target = fileURLToPath(new URL("./vegetation-vector.worker.ts", import.meta.url));
  const compiled = await build({
    configFile: false,
    logLevel: "error",
    build: { write: false, lib: { entry: target, formats: ["es"], fileName: "scatter" } },
  });
  for (const output of Array.isArray(compiled) ? compiled : [compiled]) {
    if ("output" in output)
      for (const entry of output.output)
        if (entry.type === "chunk" && entry.isEntry) return entry.code;
  }
  throw new Error("No compiled vegetation worker entry");
}

test("browser worker reproduces independent vegetation draw vectors", async ({ page }, info) => {
  // Serve a blank same-origin host. This pure CPU kernel must not depend on Babylon, a canvas,
  // a gamepad, mutable World state or the client boot sequence. No engine capability is stubbed.
  await page.route("**/__vegetation_probe", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><title>Vegetation worker reference</title>",
    }),
  );
  const production = info.project.name === "chromium-production";
  const workerUrl = production
    ? "/__vegetation_worker.js"
    : "/@fs/" + fileURLToPath(new URL("./vegetation-vector.worker.ts", import.meta.url));
  if (production) {
    const js = await compiledFixture();
    await page.route("**/__vegetation_worker.js", (route) =>
      route.fulfill({ contentType: "text/javascript", body: js }),
    );
  }
  await page.goto("/__vegetation_probe");
  const observed = await page.evaluate(
    (url: string) =>
      new Promise<unknown>((resolve, reject) => {
        const w = new Worker(url, { type: "module" });
        w.onmessage = (e: MessageEvent<unknown>) => {
          w.terminate();
          resolve(e.data);
        };
        w.onerror = (e) => {
          w.terminate();
          reject(new Error(e.message));
        };
      }),
    workerUrl,
  );
  // Known-answer integers were derived with separate SHA-256/big-endian Python arithmetic,
  // not by evaluating the Node pack and comparing two instances of the same implementation.
  expect(observed).toEqual({
    candidates: [
      [0, -51, 16, 577, 4235551260, 902],
      [1, -62, 19, 520, 3308649164, 902],
      [2, -53, 5, 761, 1333861583, 902],
    ],
    firstKey: "a31b62c7b22bdc13ee3b83d90cf8ccdc2ad4cbac95fc9d348897aebd679b6ceb/-1/0/0",
  });
});
