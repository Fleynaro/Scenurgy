/**
 * Offline compiler. Reads one local pinned input, never downloads a model.
 * Keep the actual Float32 values and separate normals; only narrow indices
 * when every index is representable. No bitmap, UV, material or GLB bytes.
 */
import { createHash } from "node:crypto";
import { readFile, writeFile, stat } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import { join } from "node:path";
import { build } from "esbuild";

const [input, folder] = process.argv.slice(2);
if (!input || !folder || (await stat(input)).size !== 3386716)
  throw Error("Expected local source GLB and empty output directory.");
const compiled = await build({
  entryPoints: ["asset-packs/star-wars/spacecraft/ships/nebulon-b/author/source.ts"],
  write: false,
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
});
const { modelFor } = await import(
  "data:text/javascript;base64," + Buffer.from(compiled.outputFiles[0].contents).toString("base64")
);
const bytes = new Uint8Array(await readFile(input));
const levels = ["near", "mid", "far"];
const budgets = [63769, 27800, 6800];
const min = [-36.4074, -102.7248, -150],
  max = [36.4074, 64.3069, 150];

/** Byte plane transposition is lossless. Gzip can then spot repetitions
 * between the same significant bytes of adjacent normal components. */
function planes(values, width) {
  const raw = Buffer.alloc(values.length * width);
  const transposed = Buffer.alloc(raw.length);
  let index = 0;
  for (const value of values) {
    if (!Number.isFinite(value)) throw Error("Nonfinite source geometry");
    if (width === 2) raw.writeUInt16LE(value, index);
    else raw.writeFloatLE(value, index);
    index += width;
  }
  for (let i = 0; i < raw.length; i++)
    transposed[(i % width) * values.length + Math.floor(i / width)] = raw[i];
  return transposed;
}
for (const [level, name] of levels.entries()) {
  const { model, report } = await modelFor(bytes, name);
  if (
    report.triangles > budgets[level] ||
    (level === 0 && report.triangles !== 63769) ||
    report.lights !== 7 ||
    report.max.some((v, i) => Math.abs(v - max[i]) >= 1) ||
    report.min.some((v, i) => Math.abs(v - min[i]) >= 1)
  )
    throw Error("Rejected silhouette/triangle count at " + name);
  const members = [],
    data = [];
  for (const mesh of model.meshes) {
    const { positions: p, normals: n, indices: t, part, material } = mesh;
    if (
      p.length !== n.length ||
      p.length % 3 ||
      t.length % 3 ||
      p.length / 3 > 65535 ||
      t.some((i) => i >= p.length / 3)
    )
      throw Error("Geometry outside profile");
    members.push([part, material, p.length / 3, t.length]);
    data.push(planes(p, 4), planes(n, 4), planes(t, 2));
  }
  const head = Buffer.from(JSON.stringify({ edition: 1, name, members }));
  const size = Buffer.alloc(4);
  size.writeUInt32LE(head.length);
  const raw = Buffer.concat([size, head, ...data]);
  const digest = createHash("sha256").update(raw).digest("hex");
  const payload = gzipSync(raw, { level: 9 }).toString("base64");
  const preamble =
    "// EF76 by Daniel (DanielAndersson), adapted under CC BY 4.0. See README.md. Geometry only.\n";
  const chunks = payload.match(/.{1,280000}/g);
  for (const [i, chunk] of chunks.entries()) {
    const rows = chunk
      .match(/.{1,112}/g)
      .map(JSON.stringify)
      .join(",\n  ");
    await writeFile(
      join(folder, name + "-" + i + ".ts"),
      preamble + "export default [\n  " + rows + ',\n].join("");\n',
      { flag: "wx" },
    );
  }
  const refs = chunks
    .map((_, i) => "import data" + i + ' from "./' + name + "-" + i + '";')
    .join("\n");
  const file =
    preamble +
    refs +
    "\nexport const bytes = " +
    raw.length +
    ";\n" +
    'export const sha256 = "' +
    digest +
    '";\nexport const packed = ' +
    chunks.map((_, i) => "data" + i).join(" + ") +
    ";\n";
  await writeFile(join(folder, name + ".ts"), file, { flag: "wx" });
  console.log(name, report.triangles, members.length, raw.length, payload.length, digest);
}
