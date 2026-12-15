// Build the two real entry points once. No loader aliases or A/B defines:
// both runs consume the same program bytes. The worker's URL is changed
// only to match its compiled file name (normally handled by Vite).
import { build } from "esbuild";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
mkdirSync(process.argv[2], { recursive: true });
const out = await build({
  bundle: true,
  loader: { ".woff2": "dataurl" },
  minify: true,
  sourcemap: false,
  write: false,
  target: "chrome127",
  format: "esm",
  entryPoints: {
    app: "apps/client/generation/main.tsx",
    "generation.worker": "apps/client/generation/generation.worker.ts",
  },
  outdir: "dist",
  define: {
    "import.meta.env.DEV": "false",
    "import.meta.env.PROD": "true",
    "import.meta.env.BASE_URL": '"/"',
    "import.meta.env": "{}",
    "process.env.NODE_ENV": '"production"',
  },
});
const files = new Map(
  out.outputFiles.map((f) => [
    "/" + f.path.split("/").at(-1),
    f.text.replaceAll("./generation.worker.ts", "./generation.worker.js"),
  ]),
);
files.set(
  "/generation.html",
  readFileSync("apps/client/generation.html", "utf8")
    .replace("./generation/main.tsx", "./app.js")
    .replace("</head>", '<link rel="stylesheet" href="/app.css"></head>'),
);
for (const [name, src] of files) writeFileSync(process.argv[2] + name, src);
