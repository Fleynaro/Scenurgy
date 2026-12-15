import { build } from "esbuild";
import { readFile } from "node:fs/promises";
import { strict as assert } from "node:assert";
const targets = {
  "urban/infill": [
    ["required", "address", "green"],
    ["required", "page", "slot"],
  ],
  "urban/traffic": [["dependencies", "p", "signal"]],
  "urban/build": [["dependencies", "page", "street", 3]],
  "core/placements": [["dependencies", "address", "required"]],
  "terrain/beach": [["dependencies", "home", "beach"]],
  "terrain/vegetation": [["dependencies", "home", "overhang"]],
};
const sampled = new Set();
const monitor = {
  name: "actual-owner-decisions",
  setup(ctx) {
    ctx.onLoad(
      {
        filter:
          /asset-packs\/generation\/(urban|core|terrain)\/(infill|traffic|build|placements|beach|vegetation)\.ts$/,
      },
      async ({ path }) => {
        const name = path.split("/generation/").at(-1).slice(0, -3);
        const sites = targets[name];
        if (!sites) return;
        sampled.add(name);
        let contents = await readFile(path, "utf8");
        for (const [map, address, origin, count = 1] of sites) {
          const key = address === "home" ? "[home.x, home.z]" : address;
          const start = map + ".set(JSON.stringify(" + key + "), " + address + ")";
          assert.equal(contents.split(start).length - 1, count, name + ":" + origin);
          const code =
            "(globalThis.seenOwner(" +
            JSON.stringify(origin) +
            ", " +
            address +
            "), " +
            start +
            ")";
          contents = contents.replaceAll(start, code);
        }
        return { contents, loader: "ts" };
      },
    );
    ctx.onEnd(() => assert.deepEqual([...sampled].sort(), Object.keys(targets).sort()));
  },
};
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
  plugins: process.argv[2].startsWith("stock") ? [] : [monitor],
  banner: {
    js: 'import{createRequire as __requireNode}from"node:module";const require=__requireNode(import.meta.url);',
  },
});
