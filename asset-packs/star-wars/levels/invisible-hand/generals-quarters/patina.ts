import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { QuartersPlan } from "./plan";

/** @param p - Measured physical datums. @param draws - Deck provider draws.
 * @returns The same meshes with shared, build-local albedo modulation.
 * A floor without faint falloff around the coaming and machinery reads
 * like a flat colour swatch in the ungrounded viewer. Approximate broad
 * contact darkening in one XZ atlas rather than generating dozens of
 * blended decal meshes. No shadow caster, world light or extra geometry.
 * Direct lamps, glass, controls and other suppliers remain untouched. */
export function temperDeck(p: QuartersPlan, draws: readonly GalleryMesh[]): GalleryMesh[] {
  const { c, deck } = p;
  if (!c.shading || c.lod === 2) return [...draws];
  const n = c.lod === 0 ? 256 : 128,
    rgba = new Uint8Array(4 * n * n);
  const span = c.halfWidth + 1,
    base = c.aft - 1,
    depth = c.shoulder + c.bowRadius + 1 - base;
  const square = (a: number) => a * a;
  const start = c.aft * 0.8,
    end = c.shoulder + c.bowRadius * 0.485,
    pitch = (end - start) / c.spotCount;
  const roll = c.seed * 0x2c9277b5;
  for (let j = 0; j < n; j++) {
    const z = base + (depth * (j + 0.5)) / n;
    const lamp =
      start +
      pitch * (0.5 + Math.min(c.spotCount - 1, Math.max(0, Math.floor((z - start) / pitch))));
    const bow = square(Math.max(0, z - c.shoulder) / c.bowRadius);
    for (let i = 0; i < n; i++) {
      const x = span * ((2 * (i + 0.5)) / n - 1),
        a = Math.abs(x),
        k = 4 * (j * n + i);
      const opening = Math.min(
        z - c.aft,
        c.halfWidth * (1 - Math.sqrt(square(x / c.halfWidth) + bow)),
      );
      const rim = Math.max(0, 1 - opening * 0.37);
      const spot = square(a - c.halfWidth * 0.577) + square(z - lamp);
      const post = square(a - deck.sx) + square(z);
      const chair = square(x) + square(z - deck.z);
      const table = square(Math.max(0, a - 1.25)) + square(Math.max(0, Math.abs(z) - 0.88));
      const lampSpill = 0.235 / (1 + 0.347 * spot) + 0.143 / (1 + square(a - c.rackSpacing) * 0.49);
      const contact =
        0.33 / (1 + post * 0.71) + 0.26 / (1 + chair * 1.09) + 0.22 / (1 + table * 1.7);
      // The noise is indexed, never stateful: a differently ordered material
      // list or an omitted piece cannot shift the abrasion pattern.
      let bits = (roll ^ Math.imul(i, 0x509d) ^ Math.imul(j, 0xf425)) >>> 0;
      bits = Math.imul(bits ^ (bits >>> 13), 0x7feb352d) >>> 0;
      const grain = (bits / 4294967296 - 0.5) * c.wear * 0.44;
      const value = Math.max(0.22, Math.min(1, 0.724 + lampSpill + grain - contact - rim * 0.29));
      const tint = 255 * (1 + (value - 1) * c.shading);
      rgba[k] = Math.round(tint);
      rgba[k + 1] = Math.round(0.986 * tint);
      rgba[k + 2] = Math.round(0.95 * tint);
      rgba[k + 3] = 255;
    }
  }
  const unit = (v: number) => Math.min(1, Math.max(0, v));
  return draws.map((m) => {
    if (m.emission || m.surfaceMap) return m;
    const uv = new Float32Array((m.positions.length / 3) * 2);
    for (let i = 0, j = 0; i < m.positions.length; i += 3, j += 2) {
      uv[j] = unit(0.5 + (m.positions[i] ?? 0) / (2 * span));
      uv[j + 1] = unit(((m.positions[i + 2] ?? 0) - base) / depth);
    }
    return { ...m, surfaceMap: { uv, rgba, width: n, height: n } };
  });
}
