/** Width-reject proof. No changes to the source colour, geometry or mip policy.
 * Keep this out of timed full-page passes. */
import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import { treeAtlas, treeCutoff } from "../../asset-packs/nature/builders/tree/growth/atlas.ts";
import {
  treeGeometry,
  treeLevels,
} from "../../asset-packs/nature/builders/tree/growth/build.ts";
import { growth, graft } from "../../asset-packs/nature/builders/tree/growth/controls.ts";
import { growthPresets as presets } from "../../asset-packs/nature/builders/tree/growth/presets.ts";
import { fingerprint } from "./hash.mjs";

const cases = [
  ...presets,
  { name: "Bare bark only", values: growth({ seed: 1, leafDensity: 0 }) },
  {
    name: "Subpixel needles",
    values: growth({
      seed: 999999,
      needle: 1,
      pinnate: 1,
      leafWidth: 0.04,
      leafSize: 0.3,
      leafPoint: 1,
      lobes: 1,
    }),
  },
  { name: "Flowers", values: growth({ seed: 30203, blossom: 1, leafPoint: 0, lobes: 1 }) },
  {
    name: "Wide frond",
    values: growth({
      seed: 303,
      pinnate: 1,
      lobes: 0,
      leafPoint: 0,
      leafWidth: 1,
      leafSize: 2,
    }),
  },
  {
    name: "Thin frond",
    values: growth({
      seed: 73,
      pinnate: 0.01,
      needle: 0.03,
      leafWidth: 0.04,
      leafSize: 0.3,
      blossom: 0.01,
    }),
  },
  ...Array.from({ length: 12 }, (_, i) => ({
    name: "Mixed " + i,
    values: graft(
      presets[i % presets.length].values,
      presets[(7 * i + 3) % presets.length].values,
      (i + 1) / 13,
      {
        seed: 1 + 23071 * i,
        needle: ((17 * i) % 101) / 100,
        pinnate: ((97 * i) % 101) / 100,
        blossom: ((3 * i) % 19) / 100,
      },
    ),
  })),
];
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
function capture(side, pixels) {
  // Deterministic *CPU box-filter reference* only. Rendering uses trilinear
  // hardware texture generation from the untouched base RGBA plane.
  const result = { rgba: sha(pixels), alpha: 0, silhouette: 0, visible: 0, mips: [] };
  const alpha = new Uint8Array(side * side);
  const mask = new Uint8Array(alpha.length);
  for (let i = 0; i < alpha.length; i++) {
    alpha[i] = pixels[i * 4 + 3];
    mask[i] = Number(alpha[i] / 255 >= treeCutoff);
    result.visible += mask[i];
  }
  result.alpha = sha(alpha);
  result.silhouette = sha(mask);
  let previous = pixels;
  for (let s = side >> 1; s; s >>= 1) {
    const bytes = new Uint8Array(s * s * 4);
    for (let y = 0; y < s; y++)
      for (let x = 0; x < s; x++) {
        const index = 4 * (2 * x + 4 * s * y);
        for (let c = 0; c < 4; c++) {
          const a = index + c,
            b = a + 8 * s;
          bytes[4 * (x + y * s) + c] = Math.round(
            (previous[a] + previous[a + 4] + previous[b] + previous[b + 4]) / 4,
          );
        }
      }
    result.mips.push(sha(bytes));
    previous = bytes;
  }
  return result;
}
assert.equal(treeCutoff, 0.34);
assert.throws(() => treeAtlas(cases[0].values, 128));
const rows = [];
for (const { name, values: p } of cases) {
  const maps = [256, 512].map((side) => {
    const map = treeAtlas(p, side);
    assert.equal(map.side, side);
    assert.equal(map.pixels.byteLength, side * side * 4);
    const facts = capture(side, map.pixels);
    if (!p.leafDensity) assert.equal(facts.visible, (side * side) / 4);
    else assert(facts.visible > (side * side) / 4);
    // Transfer must not invalidate a template or any future draw.
    const received = structuredClone(map, { transfer: [map.pixels.buffer] });
    assert.equal(map.pixels.byteLength, 0);
    assert.equal(sha(received.pixels), facts.rgba);
    return { side, ...facts };
  });
  const geometry = treeLevels.map((level) => {
    const mesh = treeGeometry(p, level, "standard");
    assert.equal(mesh.mapping.kind, "uv0");
    assert(mesh.normals.length > 0);
    return {
      level,
      hash: fingerprint(mesh),
      normal: fingerprint(mesh.normals),
      uv: fingerprint(mesh.mapping.uv),
      triangles: mesh.indices.length / 3,
    };
  });
  rows.push({ name, seed: p.seed, shape: fingerprint(p), maps, geometry });
}
assert.equal(sha(treeAtlas(cases[0].values, 256).pixels), rows[0].maps[0].rgba);
console.log(JSON.stringify({ node: process.version, rows }));
