/**
 * Deterministic offline geometry packer. Takes already selected v9 kit
 * triangles from the local authoring tool. This writes no original container,
 * unused vertex, image, material, UV, tangent or source animation.
 */
import { writeFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { join } from "node:path";

/** @param pts - Preserved rigid local point tuples; encodes exact Float32 values. */
function vector(pts) {
  const b = Buffer.alloc(12 * pts.length);
  let i = 0;
  for (const p of pts) for (const x of p) {
    if (!Number.isFinite(x)) throw Error("Invalid kit vector");
    b.writeFloatLE(x, i); i += 4;
  }
  return b;
}

/** @param i - Source vertex index. @param n - Packed normal stream. */
function normal(i, n) { return [n[3*i], n[3*i+1], n[3*i+2]]; }

/**
 * @param kit - One read-only partition with v9 geometry and semantic identity.
 * @returns Minimal indexed payload; each retained input corner stays distinct.
 */
function record(kit) {
  const owner = Buffer.from(kit.owner, "ascii");
  const coat = Buffer.from(kit.coat, "ascii");
  const count = kit.F.length * 3;
  const indices = Buffer.alloc(count * 2);
  const map = new Map(), p = [], n = [];
  let offset = 0;
  for (const face of kit.F) for (const src of face) {
    let i = map.get(src);
    if (i === undefined) {
      i = map.size;
      map.set(src, i);
      p.push(kit.points[src]);
      n.push(normal(src, kit.n));
    }
    indices.writeUInt16LE(i, offset);
    offset += 2;
  }
  const h = Buffer.alloc(12);
  h.writeUInt8(kit.i, 0);
  h.writeUInt16LE(kit.g, 1);
  h.writeUInt8(owner.length, 3);
  h.writeUInt8(coat.length, 4);
  h.writeUInt16LE(p.length, 6);
  h.writeUInt32LE(count, 8);
  return Buffer.concat([h, owner, coat, vector(p), vector(n), indices]);
}

/**
 * @param levels - The three ordered v9 budgets from the verified source classifier.
 * @param outline - The selected collar aperture vertices sorted around the real opening.
 * @param folder - Isolated output source directory, no download path or raw model filename.
 */
export async function packKit(levels, outline, folder) {
  if (levels.length !== 3 || outline.length !== 16) throw Error("Wrong source Kit shape");
  for (let lod = 0; lod < 3; lod++) {
    const { kits } = levels[lod];
    const head = Buffer.alloc(8);
    head.write("E2V9", 0, "ascii");
    head.writeUInt8(lod, 4);
    head.writeUInt8(outline.length, 5);
    head.writeUInt16LE(kits.length, 6);
    const raw = Buffer.concat([head, vector(outline), ...kits.map(record)]);
    const token = gzipSync(raw, { level: 9 }).toString("base64");
    const sha = createHash("sha256").update(raw).digest("hex");
    const preamble = "// Generated from the attributed Eta-2 source. Indexed geometry only; no maps or stock DB.\n";
    const file = preamble + "export const packed = [\n  " +
      token.match(/.{1,112}/g).map(JSON.stringify).join(",\n  ") +
      ",\n].join(\"\");\nexport const bytes = " + raw.length + ";\nexport const sha256 = " + JSON.stringify(sha) + ";\n";
    const tier = ["near", "mid", "far"][lod];
    await writeFile(join(folder, tier + ".ts"), file, { flag: "wx" });
    console.log(tier, kits.length, raw.length, file.length, sha);
  }
}

