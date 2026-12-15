import type { AssetConstruction, GalleryMesh, GalleryTextureQuality } from "@scenurgy/asset-sdk";
import type { Ig227Controls } from "./parameters";

/** @param u - Normalized U. @param v - Normalized V. @param seed - Salt.
 * @param cells - Periodic lattice count. @returns Continuously varying
 * oxide mask. Wrap neighbours before hashing so the tile has no border. */
function field(u: number, v: number, seed: number, cells: number) {
  const x = u * cells,
    y = v * cells,
    i = Math.floor(x),
    j = Math.floor(y);
  const sample = (a: number, b: number) => {
    let k =
      Math.imul(a % cells, 0x632be59b) ^
      Math.imul(b % cells, 0x85157af5) ^
      Math.imul(seed, 0x9e3779b9);
    k = Math.imul(k ^ (k >>> 16), 0x21f0aaad);
    k = Math.imul(k ^ (k >>> 15), 0x735a2d97);
    return ((k ^ (k >>> 15)) >>> 0) / 4294967296;
  };
  const smooth = (f: number) => f * f * (3 - 2 * f),
    s = smooth(x - i),
    t = smooth(y - j);
  return (
    (1 - t) * ((1 - s) * sample(i, j) + s * sample(i + 1, j)) +
    t * ((1 - s) * sample(i, j + 1) + s * sample(i + 1, j + 1))
  );
}
/** @param p - Mechanical palette. @param quality - Inspector surface
 * resolution; never a selector for geometry. @returns One shared, new tile.
 * Combine broad irregular staining and tiny chips. No cast highlights. */
function oxide(p: Ig227Controls, quality: GalleryTextureQuality) {
  const size = { eco: 64, standard: 128, hd: 256, ultra: 512 }[quality],
    rgba = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const u = (i + 0.5) / size,
        v = (j + 0.5) / size;
      const stain =
        0.57 * field(u, v, p.seed, 5) +
        0.29 * field(u, v, p.seed + 1, 18) +
        0.14 * field(u, v, p.seed + 2, 53);
      const grit = field(u, v, p.seed + 3, size);
      const pits = Math.max(0, grit + stain - 1.39);
      const amount = p.wear * (0.18 * stain + 0.093 * grit + 1.01 * pits);
      const start = (j * size + i) * 4;
      rgba[start] = Math.round(255 * (1 - 0.79 * amount));
      rgba[start + 1] = Math.round(255 * (1 - 0.94 * amount));
      rgba[start + 2] = Math.round(255 * (1 - amount));
      rgba[start + 3] = 255;
    }
  return { width: size, height: size, rgba, repeatV: true as const };
}
/** @param c - Authoritative construction. @param p - Admitted recipe.
 * @param q - Surface budget. @returns A material and semantics decorator.
 * Keep the primary oxide UVs in bind space; rolling a rim carries the same
 * chips instead of sliding over a stationary world-space noise field. */
export function coat(c: AssetConstruction, p: Ig227Controls, q: GalleryTextureQuality) {
  const types = new Map(c.parts.map((part) => [part.id, part.type]));
  const slots = new Map(c.slots.map((slot) => [slot.id, slot]));
  const tile = oxide(p, q);
  return (mesh: GalleryMesh): GalleryMesh => {
    const ranges = mesh.surfaces;
    if (!ranges) throw Error("Missing ring surface");
    const surfaces = ranges.map((s) => {
      const slot = slots.get(s.slot);
      if (!slot || slot.part !== s.part) throw Error("IG-227 surface owner changed");
      const partType = types.get(slot.part);
      if (!partType) throw Error("Missing IG-227 semantic type");
      return { ...s, partType, substance: slot.substance };
    });
    const source = { ...mesh, surfaces };
    if (mesh.material.endsWith(".light")) return source;
    if (mesh.material.endsWith(".joint"))
      return { ...source, stock: "rubber", stockStrength: 0.42 };
    if (/\.(strut|gloss|dark)$/u.test(mesh.material))
      return {
        ...source,
        stock: mesh.material.endsWith(".dark") ? "polymer" : "metal",
        stockStrength: 0.51,
        weathering: 0.4 * p.wear,
      };
    const v = mesh.positions,
      uv = new Float32Array((v.length * 2) / 3),
      pitch = p.scale * 1.21;
    // A fixed oblique projection avoids UV collapse on all three principal
    // planes and ensures winding and LOD cannot change the surface frame.
    for (let i = 0, j = 0; i < v.length; i += 3, j += 2) {
      const x = Number(v[i]),
        y = Number(v[i + 1]),
        z = Number(v[i + 2]);
      uv[j] = (x - 0.659 * z) / pitch;
      uv[j + 1] = (0.34 * x + 0.53 * z - y) / pitch;
    }
    const byte = (shift: number) => ((p.treadTint >>> shift) & 255) / 255;
    const band = mesh.material.endsWith(".inset");
    return {
      ...source,
      ...(band && { color: [byte(16), byte(8), byte(0)] as const }),
      metallic: band ? 0.155 : 0.294,
      roughness: (band ? 0.865 : 0.777) - 0.396 * p.gloss,
      weathering: p.wear * 0.36,
      surfaceMap: { ...tile, uv },
    };
  };
}
