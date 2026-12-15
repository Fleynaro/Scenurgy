import { build } from "esbuild";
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
});
