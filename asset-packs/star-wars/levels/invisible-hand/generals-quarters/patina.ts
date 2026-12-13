import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { QuartersPlan } from "./plan";

/** @param p - Measured physical datums. @param draws - Deck provider draws.
 * @returns The same meshes with shared, build-local albedo modulation.
 * Only the wear recipe and seed affect deck grain. Fixture positions,
 * adjoining furniture and lamp intensity belong to the scene instead. */
export function temperDeck(p: QuartersPlan, draws: readonly GalleryMesh[]): GalleryMesh[] {
  const { c } = p;
  if (!c.shading || !c.wear || c.lod === 2) return [...draws];
  const n = c.lod === 0 ? 256 : 128,
    rgba = new Uint8Array(4 * n * n);
  const span = c.halfWidth + 1,
    base = c.aft - 1,
    depth = c.shoulder + c.bowRadius + 1 - base;
  const roll = c.seed * 0x2c9277b5;
  for (let i = 0; i < n * n; i++) {
    let bits = Math.imul(roll ^ i, 0x7feb352d);
    bits = Math.imul(bits ^ (bits >>> 13), 0x85ebca6b);
    const value = Math.round(255 * (1 - c.wear * c.shading * 0.44 * ((bits >>> 0) / 4294967296)));
    rgba.set([value, value, value, 255], i * 4);
  }
  const unit = (v: number) => Math.min(1, Math.max(0, v));
  return draws.map((m) => {
    if (!m.metallic || m.surfaceMap) return m;
    const uv = new Float32Array((m.positions.length / 3) * 2);
    for (let i = 0, j = 0; i < m.positions.length; i += 3, j += 2) {
      uv[j] = unit(0.5 + (m.positions[i] ?? 0) / (2 * span));
      uv[j + 1] = unit(((m.positions[i + 2] ?? 0) - base) / depth);
    }
    return { ...m, surfaceMap: { uv, rgba, width: n, height: n } };
  });
}
