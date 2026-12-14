import { resolve } from "node:path";
import { build } from "vite";
import type { Plugin } from "vite";
import { describe, expect, it } from "vitest";

// A dependency in the package manifest is not necessarily executed. Conversely a
// single dynamic import in a conditionally used provider can pull the old engine
// in even though the first example loads without it. Inspect resolved JS edges
// after TS erasure and before Rollup removes unused re-exports.
const legacy = [
  /(?:^|\/)packages\/(?:generation|world|solver|spatial-solver|rule-sdk)(?:\/|$)/u,
  /(?:^|\/)apps\/world-host\//u,
  /(?:^|\/)asset-packs\/[^/]+\/(?:semantics|specialists|world)\//u,
  /(?:^|\/)asset-packs\/settlement\/compatibility\//u,
  /(?:^|\/)asset-packs\/(?:animals|animations|atlas|characters|meridian|star-wars|vehicles|wardrobe)\//u,
  // Catch a workspace package that was externalized, rather than resolved.
  /^@scenurgy\//u,
];

function clean(id: string): string {
  return id.replaceAll("\\", "/").replace(/[?#].*$/u, "");
}

type Edges = ReadonlyMap<string, readonly string[]>;

/** Follow only this entry's closure. A multi-page app can legitimately serve
 * the old Composer in a separate entry, and workers have their own graph. */
function closure(edges: Edges, roots: readonly string[]) {
  const reached = new Set<string>();
  const work = roots.map((id) => ({ id, path: clean(id) }));
  for (const { id, path } of work) {
    if (reached.has(id)) continue;
    reached.add(id);
    if (legacy.some((pattern) => pattern.test(clean(id)))) {
      throw new Error("Vector entry reaches a legacy or excluded module:\n" + path);
    }
    for (const child of edges.get(id) ?? []) {
      work.push({ id: child, path: path + "\n  → " + clean(child) });
    }
  }
  return [...reached].map(clean);
}

function inspect(save: (files: readonly string[]) => void): Plugin {
  return {
    name: "vector-test:import-closure",
    buildEnd(error) {
      if (error) return;
      const graph = new Map<string, string[]>();
      const entries: string[] = [];
      for (const id of this.getModuleIds()) {
        const info = this.getModuleInfo(id);
        if (!info) continue;
        if (info.isEntry) entries.push(id);
        graph.set(id, [...info.importedIds, ...info.dynamicallyImportedIds]);
      }
      save(closure(graph, entries));
    },
  };
}

describe("Vector editor isolation", () => {
  it("catches a lazy pack barrel, not a separate legacy page or a type declaration", () => {
    const legacyLeaf = String.raw`C:\code\packages\generation\index.ts?pick=1`;
    const graph = new Map([
      ["world.html", [legacyLeaf]],
      ["generation.html", ["authoring.ts"]],
      ["authoring.ts", []],
      ["provider.ts", ["barrel.ts"]],
      ["barrel.ts", [legacyLeaf]],
    ]);
    expect(closure(graph, ["generation.html"])).toEqual(["generation.html", "authoring.ts"]);
    graph.set("authoring.ts", ["provider.ts"]);
    expect(() => closure(graph, ["generation.html"])).toThrow(
      /barrel\.ts\s+→ .*generation\/index/u,
    );
  });

  it("keeps the real editor cold and sends native generation only to a dedicated worker", async () => {
    const client: string[] = [];
    const workers: string[] = [];
    // Build only this public HTML entry in memory, not the entire legacy site.
    // Rendering vendors are leaves for this check: no workspace edge is external.
    const external = /^@babylonjs\//u;
    const root = resolve("apps/client");
    await build({
      configFile: false,
      root,
      publicDir: false,
      logLevel: "silent",
      plugins: [inspect((files) => client.push(...files))],
      worker: {
        format: "es",
        plugins: () => [inspect((files) => workers.push(...files))],
        rollupOptions: { external },
      },
      build: {
        write: false,
        target: "es2022",
        minify: false,
        reportCompressedSize: false,
        rollupOptions: { input: resolve(root, "generation.html"), external },
      },
    });
    expect(client.some((path) => path.endsWith("/apps/client/generation.html"))).toBe(true);
    expect(workers.some((path) => path.endsWith("/generation/generation.worker.ts"))).toBe(true);
    const construction = /\/asset-packs\/(?!generation\/)/u;
    const execution =
      /\/asset-packs\/generation\/(?:index\.ts|core\/(?:prepare|page|placements)\.ts|(?:terrain|urban|interiors?|resolver)\/)/u;
    expect(client.filter((path) => construction.test(path) || execution.test(path))).toEqual([]);
    expect(workers.some((path) => path.endsWith("/generation/core/page.ts"))).toBe(true);
    // Reachability is necessary, not sufficient: per-domain geometry tests
    // separately verify displayable native output. A manifest-only adapter
    // with no emitted JS edge cannot satisfy this part of the contract.
    const packs = new Set(workers.map((path) => path.split("/asset-packs/")[1]?.split("/")[0]));
    for (const name of [
      "atmosphere",
      "base",
      "buildings",
      "cosmos",
      "furniture",
      "indoor-props",
      "interior",
      "levels",
      "nature",
      "public-space",
      "routes",
      "rural-stock",
      "settlement",
      "streetscape",
      "transit-fixtures",
      "utilities",
    ])
      expect(packs).toContain(name);
  }, 30_000);
});
