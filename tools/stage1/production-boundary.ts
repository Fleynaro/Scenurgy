import type { Plugin } from "vite";

// The reference editions are executable regression oracles. Shared geometric
// operations, renderers and survey algorithms remain available to real packs.
// Match only the fixed request readers and their scene-wide coordinators.
const retired = [
  /(?:^|\/)apps\/client\/(?:hall|crossing)\/(?:generation|requirements)\.ts$/u,
  /(?:^|\/)asset-packs\/settlement\/compatibility\/river-site\/river-site-(?:generation|requirements)\.ts$/u,
];

/** @returns A fresh build check for each application and worker module graph.
 * Rollup has resolved package exports, relative paths, dynamic imports and glob
 * expansions by buildEnd. This catches a hidden lazy fallback even if a particular
 * preset never exercises it. Type-only dependencies are absent from the graph.
 * Dev-only reference reviews deliberately keep access to the historical fixtures. */
export function productionBoundary(): Plugin {
  return {
    name: "scenurgy-production-boundary",
    apply: "build",
    buildEnd(error) {
      if (error) return;
      for (const id of this.getModuleIds()) {
        const file = id.replaceAll("\\", "/").replace(/[?#].*$/u, "");
        if (retired.some((pattern) => pattern.test(file))) {
          this.error("Reference-only scene adapter reached a production bundle: " + file);
        }
      }
    },
  };
}
