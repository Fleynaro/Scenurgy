import type { GallerySurfaceMap, GeometryBatch } from "@scenurgy/asset-sdk";
import type { TransferControls, Detail } from "./controls";
import type { Paint } from "./identity";

/** @param c - Finish recipe. @param lod - Requested detail.
 * @returns A small shared, deterministic grain field. Raised ribs blank off
 * bounce from the side lamps at their base; the shoulder picks up a cooler
 * wash. These are albedo estimates, not dynamic lights or baked camera views. */
export function metal(c: TransferControls, lod: Detail) {
  const size = ([256, 128, 64] as const)[lod];
  const rgba = new Uint8Array(4 * size * size);
  // Integer hash instead of mutable PRNG state. Dirt flecks, longer scoring
  // and low-frequency milling vary independently. A half-texel gutter avoids
  // filtering a bright edge into the other side of a plate.
  const noise = (i: number) => {
    let n = Math.imul(i ^ 0x354f9af1, 0x45d9f3b);
    n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
    return (n >>> 0) / 4294967296 - 0.5;
  };
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = x + y * size;
      const u = (x + 0.5) / size,
        v = (y + 0.5) / size;
      const fleck = noise(i) + noise(Math.floor(x / 3) + 1221 * Math.floor(y / 3)) * 0.28;
      const streak =
        noise(y + 374 * Math.floor(x / 19)) * 0.33 + Math.cos((u + v * 0.19) * 53) * 0.073;
      const value = Math.round(255 * (0.909 + c.wear * (fleck * 0.42 + streak * 0.35 - 0.095)));
      const k = i * 4;
      rgba[k] = rgba[k + 1] = rgba[k + 2] = Math.min(255, Math.max(0, value));
      rgba[k + 3] = 255;
    }
  /** @param b - One unshared optical batch. @param paint - Region type.
   * @returns Per-occurrence normalized UVs. The two principal axes of each
   * local sheet span their own atlas chart even after the sweep turns.
   * Finer repetitive parts use the same high-frequency layer without a
   * per-feature texture allocation or any runtime material switches. */
  return (b: GeometryBatch, paint: Paint) => {
    const { positions: p, indices: ix } = b;
    const uv = new Float32Array((p.length / 3) * 2);
    const colors = new Float32Array((p.length / 3) * 4);
    const floor = paint === "tile" || paint === "deck",
      ceiling = paint === "crown";
    const tint = [(c.light >> 16) / 255, ((c.light >> 8) & 255) / 255, (c.light & 255) / 255];
    for (const s of b.surfaces) {
      const low = [Infinity, Infinity, Infinity],
        high = [-Infinity, -Infinity, -Infinity];
      const end = s.firstIndex + s.indexCount;
      for (let i = s.firstIndex; i < end; i++) {
        const k = 3 * (ix[i] ?? NaN);
        for (let a = 0; a < 3; a++) {
          const q = p[k + a] ?? NaN;
          low[a] = Math.min(low[a] ?? NaN, q);
          high[a] = Math.max(high[a] ?? NaN, q);
        }
      }
      const width = (a: number) => (high[a] ?? NaN) - (low[a] ?? NaN);
      const axis = width(0) > width(2) ? 0 : 2;
      const other = floor || ceiling ? 2 - axis : 1;
      const value = (k: number, a: number) =>
        Math.min(1, Math.max(0, ((p[k + a] ?? 0) - (low[a] ?? 0)) / Math.max(1e-6, width(a))));
      const shade =
        0.88 +
        0.08 *
          noise(s.slot.length + Math.round(13 * (low[0] ?? 0)) + Math.round(17 * (low[2] ?? 0)));
      const receiving = !floor && !ceiling && width(1) > 0.35;
      for (let i = s.firstIndex; i < end; i++) {
        const j = ix[i] ?? NaN,
          k = j * 3;
        const u = value(k, axis),
          v = value(k, other);
        uv[2 * j] = 0.006 + u * 0.988;
        uv[2 * j + 1] = 0.006 + v * 0.988;
        const wash = receiving ? Math.min(0.42, c.glow * c.fill * 0.31) * v * v : 0;
        const body = receiving ? shade * (0.68 + 0.32 * v) : shade;
        for (let a = 0; a < 3; a++) colors[4 * j + a] = Math.min(1, body + wash * (tint[a] ?? 0));
        colors[4 * j + 3] = 1;
      }
    }
    const surfaceMap: GallerySurfaceMap = { rgba, width: size, height: size, uv };
    return { surfaceMap, colors };
  };
}
