import { expect, it } from "vitest";
import { resolve } from "node:path";
import { build } from "vite";
import { productionBoundary } from "../../tools/stage1/production-boundary";

/** @param path - Final resolved module ID, hidden behind a lazily loaded alias.
 * @returns A real in-memory production build. Supplying a literal source path to
 * the assertion alone would miss the bundler's dynamic-import traversal. */
function bundle(path: string, worker = false) {
  return build({
    configFile: false,
    logLevel: "silent",
    publicDir: false,
    worker: { format: "es", plugins: () => [productionBoundary()] },
    build: { write: false, minify: false, rollupOptions: { input: "entry" } },
    plugins: [
      {
        name: "isolated-module-graph",
        resolveId(id) {
          if (id === "entry") return "/fixture/entry.js";
          if (id === "late-provider") return path;
          return undefined;
        },
        load(id) {
          if (id === "/fixture/entry.js")
            return 'export const open = () => import("late-provider");';
          if (!worker && id === path) return "export const registered = true;";
          return undefined;
        },
      },
      productionBoundary(),
    ],
  });
}

it.each([
  "/checkout/apps/client/hall/generation.ts",
  "C:\\workspace\\apps\\client\\crossing\\requirements.ts?revision=2",
  // Vite still looks for ancestor tsconfig files when our plugin supplies a
  // virtual source. A fabricated root home directory fails for unprivileged CI.
  resolve("asset-packs/settlement/compatibility/river-site/river-site-generation.ts").replaceAll(
    "\\",
    "/",
  ),
])("rejects a lazy production import of a fixed request adapter at %s", async (path) => {
  await expect(bundle(path)).rejects.toThrow("Reference-only scene adapter");
});

it.each([
  "/checkout/asset-packs/settlement/hall-shell/profile.ts",
  "/checkout/asset-packs/settlement/specialists/circulation/span-route.ts",
])("preserves reusable geometry at %s", async (path) => {
  await expect(bundle(path)).resolves.toBeDefined();
});

it("applies the same boundary inside a separately resolved worker", async () => {
  const file = resolve("apps/client/crossing/requirements.ts").replaceAll("\\", "/");
  await expect(bundle(file + "?worker", true)).rejects.toThrow("Reference-only scene adapter");
});
