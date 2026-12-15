import { build } from "esbuild";
import { readFile } from "node:fs/promises";
import { strict as assert } from "node:assert";

// These probes are injected into a temporary bundle only. Match the pinned
// statements exactly. Do not add awaits, replace providers, or reorder jobs.
const points = {
  "tools/owner-scope/worker.mjs": [
    ["let begin;", 'import { beginPage, stats } from "./observer.mjs";\nlet begin;'],
    ["begin = performance.now();", "beginPage(); begin = performance.now();"],
    ["{ value, begin,", "{ value, stats, begin,"],
  ],
  "tools/owner-scope/flight.mjs": [
    ["({ value, seen, begin, posted })", "({ value, stats, seen, begin, posted })"],
    ["Object.assign(it, {", "Object.assign(it, { stats,"],
    [
      "data.windows.push(entry);",
      "entry.census = [c, ...external].map(({ id, stamp, crop, slot, stats }) => ({ id, stamp, crop, slot, stats })); data.windows.push(entry);",
    ],
  ],
  "asset-packs/generation/resolver/cache.ts": [
    [
      "return old.result;",
      'globalThis.probe.lru("hit", key, request, old.bytes); return old.result;',
    ],
    [
      "total -= old.bytes;",
      'globalThis.probe.lru("invalidated", key, request, old.bytes); total -= old.bytes;',
    ],
    [
      "const result = await existing.job;",
      'globalThis.probe.lru("joined", key, request); const result = await existing.job;',
    ],
    [
      "if (existing || pending.size >= 16) return resolve(request);",
      'if (existing || pending.size >= 16) {globalThis.probe.lru("bypass", key, request);return resolve(request);}',
    ],
    [
      "const job = resolve(request);",
      'globalThis.probe.lru("miss", key, request); const job = resolve(request);',
    ],
    [
      "if (!result.asset) return result;",
      'if (!result.asset) {globalThis.probe.lru("rejected", key, request); return result;}',
    ],
    [
      "entries.delete(head.value[0]);",
      'globalThis.probe.lru("evicted", head.value[0], undefined, head.value[1].bytes); entries.delete(head.value[0]);',
    ],
    [
      "total += bytes;",
      'total += bytes; globalThis.probe.lru("admitted", key, request, bytes, total);',
    ],
  ],
  "asset-packs/generation/resolver/registry.ts": [
    [
      "const result = await provider.build(request);",
      "globalThis.probe.build(provider, request); const result = await provider.build(request);",
    ],
    ["let cost = charge(a);", "let cost = charge(a); globalThis.probe.main(request, a, cost);"],
    [
      "cost += charge(projected.asset);",
      "cost += charge(projected.asset); globalThis.probe.alt(request, lod, projected.asset, cost);",
    ],
    [
      "return { asset: { ...a, min, max, anchor } };",
      "globalThis.probe.final(request,min,max,anchor); return { asset: { ...a, min, max, anchor } };",
    ],
  ],
  "apps/client/generation/generation.worker.ts": [
    [
      "send(id, packet);",
      "globalThis.probe.emit(raw.instances, result.instances); send(id, packet);",
    ],
  ],
};
const seen = new Set();
await build({
  entryPoints: ["tools/owner-scope/flight.mjs", "tools/owner-scope/worker.mjs"],
  platform: "node",
  target: "node22",
  format: "esm",
  bundle: true,
  outdir: "js",
  outExtension: { ".js": ".mjs" },
  minify: true,
  define: { "import.meta.env": "{}", "process.env.NODE_ENV": '"production"' },
  banner: {
    js: 'import{createRequire as __requireNode}from"node:module";const require=__requireNode(import.meta.url);',
  },
  plugins: [
    {
      name: "bounded-owner-census",
      setup(api) {
        api.onLoad({ filter: /\.(ts|mjs)$/ }, async ({ path }) => {
          const key = path.slice(process.cwd().length + 1);
          if (!Object.hasOwn(points, key)) return;
          seen.add(key);
          let src = await readFile(path, "utf8");
          for (const [from, to] of points[key]) {
            assert.equal(src.split(from).length, 2, key + ": " + from);
            src = src.replace(from, to);
          }
          return { contents: src, loader: key.endsWith(".ts") ? "ts" : "js" };
        });
      },
    },
  ],
});
assert.deepEqual(seen, new Set(Object.keys(points)));
