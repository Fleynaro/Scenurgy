import type * as Frames from "./gallery-default-frames";
import { lstat, mkdir, readFile, readdir, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { format, resolveConfig } from "prettier";
import { runnerImport } from "vite";

const [mode, ...extra] = process.argv.slice(2);
if ((mode !== "--check" && mode !== "--write") || extra.length)
  throw Error("Expected gallery:previews -- --check or --write");

const root = fileURLToPath(new URL("../", import.meta.url));
const folder = join(root, "apps/client/gallery/default-previews");

// An unresolved lazy import must fail rather than make the process
// appear successful with an empty or partial inventory.
const alarm = setTimeout(() => {
  throw Error("Gallery cover generation timed out");
}, 120000);
let output: typeof Frames;
try {
  const result = await runnerImport<typeof Frames>(join(root, "tools/gallery-default-frames.ts"), {
    root,
    configFile: false,
    envFile: false,
    ssr: { noExternal: [/^@scenurgy\//u] },
  });
  output = result.module;
} finally {
  clearTimeout(alarm);
}

const { manifest, images } = output;
const size = Array.from(images.values()).reduce((sum, bytes) => sum + bytes.length, 0);
const files = new Map(images);
files.set(
  "manifest.json",
  Buffer.from(
    await format(JSON.stringify(manifest), {
      ...(await resolveConfig(join(folder, "manifest.json"))),
      parser: "json",
    }),
  ),
);

// Validate the full inventory before publishing even the first byte.
// Never silently delete stale images or follow an output symlink.
if (mode === "--write") await mkdir(folder, { recursive: true });
if (!(await lstat(folder)).isDirectory()) throw Error("Expected a plain preview directory");
for (const entry of await readdir(folder, { withFileTypes: true })) {
  if (entry.name === "README.md") continue;
  if (!entry.isFile() || !files.has(entry.name))
    throw Error("Review unowned or stale preview: " + entry.name);
}
for (const [name, bytes] of files) {
  const path = join(folder, name);
  if (mode === "--check") {
    if (!(await readFile(path)).equals(bytes)) throw Error("Stale Gallery preview: " + name);
  } else {
    // Exclusive creation followed by same-directory replacement; publish
    // the manifest last, after every PNG was successfully encoded.
    const temp = path + "." + String(process.pid) + ".part";
    await writeFile(temp, bytes, { flag: "wx" });
    await rename(temp, path);
  }
}
console.log(JSON.stringify({ mode, defaults: images.size, bytes: size }));
