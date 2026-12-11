import { expect, test } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import type { exerciseOpticalWorker } from "./optical-worker-fixture";

/** Both profiles use the real Worker constructor. The production harness routes its entire
 * Vite-built module graph (including the shared compute worker's lazy chunks) at one origin.
 * No renderer, canvas, network exporter or test-only dispatch branch is involved. */
test("static optical batches keep native worker ownership, attenuation and live-stamp fences", async ({
  context,
  page,
}, info) => {
  const path = fileURLToPath(new URL("./optical-worker-fixture.ts", import.meta.url));
  let module = "/@fs/" + path;
  if (info.project.name === "chromium-production") {
    const output = await build({
      configFile: false,
      base: "/__optic_assets/",
      logLevel: "error",
      worker: { format: "es" },
      build: {
        write: false,
        target: "es2022",
        lib: { entry: path, formats: ["es"], fileName: "optical-test" },
        rollupOptions: { output: { inlineDynamicImports: true } },
      },
    });
    const assets = new Map<string, string | Buffer>();
    for (const r of Array.isArray(output) ? output : [output])
      if ("output" in r)
        for (const file of r.output) {
          const url = "/__optic_assets/" + file.fileName;
          assets.set(
            url,
            file.type === "chunk"
              ? file.code
              : typeof file.source === "string"
                ? file.source
                : Buffer.from(file.source),
          );
          if (file.type === "chunk" && file.isEntry) module = url;
        }
    await context.route("**/__optic_assets/**", async (route) => {
      const body = assets.get(new URL(route.request().url()).pathname);
      if (body === undefined) {
        await route.abort();
        return;
      }
      await route.fulfill({ contentType: "text/javascript", body });
    });
  }
  await context.route("**/__optics_host", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><title>Static optical evidence</title>",
    }),
  );
  await page.goto("/__optics_host");
  const result = await page.evaluate(async (path) => {
    const fixture = (await import(/* @vite-ignore */ path)) as {
      exerciseOpticalWorker: typeof exerciseOpticalWorker;
    };
    return fixture.exerciseOpticalWorker();
  }, module);
  expect(result.originalBytes).toBe(48);
  expect(result.observed.kind).toBe("Observed");
  if (result.observed.kind !== "Observed") throw Error("No worker optical evidence");
  expect(result.observed.rays).toEqual(result.expected);
  // Independent square-plane oracle: the centre hits both 80% sheets on their triangle
  // seams, whereas x=1.5 intersects only the shifted opaque square 2.5m ahead.
  expect(result.observed.rays[0]).toMatchObject({ kind: "Clear", crossings: 2 });
  if (result.observed.rays[0]?.kind !== "Clear") throw Error("Expected two transmissive sheets");
  expect(result.observed.rays[0].transmission).toBeCloseTo(0.64, 14);
  expect(result.observed.rays[1]).toMatchObject({
    kind: "Blocked",
    distance: 2.5,
    surface: { instance: "object:wall", part: "patch", slot: "face" },
  });
  expect(result.observed.rays[2]).toEqual({ kind: "Clear", transmission: 1, crossings: 0 });
  expect(result.late).toEqual({ kind: "Unknown", reason: "StaleSnapshot" });
  expect(result.aborted).toEqual({ kind: "Unknown", reason: "Cancelled" });
  expect(result.evicted).toEqual({ kind: "Unknown", reason: "WorkerUnavailable" });
  expect(result.lost).toEqual({ kind: "Unknown", reason: "WorkerUnavailable" });
  expect(result.coldGap).toMatchObject({
    kind: "Observed",
    rays: [{ kind: "Unknown", reason: "CoverageGap" }],
  });
  await expect.poll(() => page.workers().length).toBe(0);
});
