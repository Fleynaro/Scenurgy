import { build } from "esbuild";
import fs from "node:fs/promises";
const split = {
  name: "worker-cpu",
  setup(ctx) {
    ctx.onLoad(
      {
        filter:
          /(?:asset-packs\/generation\/(?:core\/page|resolver\/(?:registry|index)|urban\/build)|asset-packs\/streetscape\/construction\/(?:assembly|provider|surface)|packages\/contracts\/values\/canonical|packages\/asset-sdk\/(?:gallery-provider|validation)|apps\/client\/generation\/generation\.worker|asset-packs\/nature\/builders\/tree\/growth\/(?:build|atlas)|asset-packs\/buildings\/(?:inspection|houses\/construction|(?:houses|apartments|commercial|industrial)\/materials))\.ts$/,
      },
      async ({ path }) => {
        let contents = await fs.readFile(path, "utf8");
        const probe = "globalThis.sceneProbe";
        function replace(old, next) {
          if (contents.split(old).length !== 2) throw Error(path + " drift: " + old);
          contents = contents.replace(old, next);
        }
        function wrap(start, end, tag) {
          const i = contents.indexOf(start),
            a = i + start.length,
            b = contents.indexOf(end, a);
          if (i < 0 || b < 0 || contents.indexOf(start, a) > 0)
            throw Error(path + " drift: " + tag);
          contents =
            contents.slice(0, a) +
            "const _from=" +
            probe +
            "?.start();try{" +
            contents.slice(a, b) +
            "}finally{" +
            probe +
            "?.end('" +
            tag +
            "',_from);}" +
            contents.slice(b);
        }
        if (path.endsWith("/page.ts")) {
          replace(
            "const required = await projectRequired(",
            probe + ".phase('plan'); const required = await projectRequired(",
          );
          replace("const urban =\n", probe + ".phase('required');const urban =\n");
          replace(
            "const terrain = await buildTerrain(",
            probe + ".phase('urban'); const terrain = await buildTerrain(",
          );
          replace(
            "return packet(address, bounds, [required, urban, terrain]);",
            probe +
              ".phase('terrain'); return packet(address, bounds, [required, urban, terrain]);",
          );
        }
        if (path.endsWith("/urban/build.ts")) {
          replace(
            "const district = await infill(layout, surface, plan);",
            probe + ".phase('streets'); const district = await infill(layout, surface, plan);",
          );
        }
        if (path.endsWith("/registry.ts"))
          replace(
            "await provider.build(request);",
            "await " + probe + ".scope('native',provider.id,()=>provider.build(request));",
          );
        if (path.endsWith("/index.ts")) {
          replace("return async (r) => {", "const resolveRequest=async (r) => {");
          replace(
            "return cache(key, r, resolve);\n  };",
            "return cache(key, r, resolve);\n  };return r=>" +
              probe +
              ".scope('all',r.classId,()=>resolveRequest(r));",
          );
        }
        if (path.endsWith("/canonical.ts"))
          replace(
            "return writer.result();",
            "const text=writer.result();" +
              probe +
              "?.noteCanonical(input,text.length);return text;",
          );
        if (path.endsWith("/canonical.ts"))
          wrap(
            "export function canonicalJson(input: unknown, limits: InputLimits = defaultInputLimits): string {",
            "\n}",
            "canonical",
          );
        if (path.endsWith("/assembly.ts")) {
          wrap("inspect = false): AssetConstruction {", "\n  }", "describe");
          wrap(
            'emit(level: Level, signal: AbortSignal, tier: Tier = "standard") {',
            "\n  }",
            "emit",
          );
        }
        if (path.endsWith("/provider.ts")) wrap("plan(p) {", "\n    }", "plan");
        if (path.endsWith("/generation.worker.ts")) {
          replace("const light = sky", probe + ".phase('result'); const light = sky");
          replace(
            "const packet = readPacket(",
            probe + ".phase('sky'); const packet = readPacket(",
          );
          replace(
            "const packet = structuredClone(data);",
            probe + ".phase('admitted'); const packet = structuredClone(data);",
          );
          replace(
            "prepareChannels(packet);",
            probe + ".phase('cloned'); prepareChannels(packet);" + probe + ".phase('channels');",
          );
        }
        if (path.endsWith("/gallery-provider.ts")) {
          wrap("  validateBuiltAsset(prepared, built, limits);", "\n}", "project");
          replace(
            "const prepared = await operation.prepare(",
            "const prepared = await " + probe + ".measure('prepare',async()=>operation.prepare(",
          );
          replace(
            ');\n  if (prepared.kind !== "Witness")',
            '));\n  if (prepared.kind !== "Witness")',
          );
          replace(
            "const built = await operation.build(",
            "const built = await " + probe + ".measure('build',async()=>operation.build(",
          );
          replace(');\n  if (built.kind !== "Witness")', '));\n  if (built.kind !== "Witness")');
        }
        if (path.endsWith("/validation.ts")) {
          wrap("): GeometryReport {", "\n}", "validateBuilt");
          wrap("): PreparedAsset {", "\n}", "validatePrepared");
        }
        if (path.endsWith("/growth/build.ts"))
          wrap("  quality?: GalleryGeometryQuality,\n): GeometryBatch {", "\n}", "treeMesh");
        if (path.endsWith("/growth/atlas.ts"))
          wrap(
            "export function treeAtlas(p: Growth, side: 256 | 512 = 512): TreeAtlas {",
            "\n}",
            "atlas",
          );
        if (path.endsWith("/surface.ts"))
          wrap("export function palette(p: GalleryValues) {", "\n}", "palette");
        if (path.endsWith("/materials.ts"))
          wrap(": Readonly<Record<string, GalleryFinish>> {", "\n}", "palette");
        if (path.endsWith("/inspection.ts"))
          wrap(
            'export function inspectJoinery(d: Draft, quality: GalleryGeometryQuality = "standard") {',
            "\n}",
            "buildingMesh",
          );
        if (path.endsWith("/houses/construction.ts"))
          wrap("  interactive = false,\n) {", "\n}", "houseDraft");
        return { contents, loader: "ts" };
      },
    );
  },
};

await build({
  plugins: [split],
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
});
