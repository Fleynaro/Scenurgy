import type { GeometryBatch } from "@scenurgy/asset-sdk";
import type { HangarLod, MainHangarControls } from "./controls";
import type { Coating } from "./identity";
/** An integer field rather than a PRNG: raising LOD on another assembly
 * cannot shift the tarnish on this one. @returns Unit scalar. */
export function speck(seed: number, i: number) {
  let n = Math.imul(i ^ seed, 0x27d4eb2d);
  n = Math.imul(n ^ (n >>> 15), 0x85ebca6b);
  return ((n ^ (n >>> 13)) >>> 0) / 4294967296;
}
/** @param c - Global finish palette. @returns Low-cost coatings used by
 * every independent module. The gallery has no interior bounce lighting.
 * Use a pigment-relative fill for the reflected light of the apron. This
 * art-directed ambient term never turns a metal slot into a light source
 * or changes its optical class; only actual lamps track the gain control. */
export function finishes(c: MainHangarControls) {
  const swatch = (rgb: number, v: number, metallic: number, emission = 0) => {
    const ch = (i: number) => Math.min(1, (v * ((rgb >> i) & 255)) / 255);
    return {
      color: [ch(16), ch(8), ch(0)] as const,
      metallic,
      roughness: emission ? 0.28 : 0.89 - 0.54 * c.gloss,
      emission: emission ? c.gain * emission : c.bounce,
      weathering: emission ? 0 : c.wear * 0.56,
    };
  };
  return {
    wall: swatch(c.paint, 1.07, 0.28),
    jade: swatch(c.frame, 1, 0.36),
    rim: swatch(c.soffit, 1.27, 0.32),
    steel: swatch(c.steel, 0.94, 0.48),
    white: swatch(c.steel, 1.24, 0.32),
    ink: swatch(c.frame, 0.25, 0.21),
    cut: swatch(c.soffit, 0.57, 0.36),
    rail: swatch(c.soffit, 0.9, 0.38),
    brass: swatch(0x83734a, 1, 0.57),
    warm: swatch(c.lamp, 1, 0, 1.2),
    cool: swatch(c.line, 1, 0, 0.93),
    guide: swatch(c.line, 1, 0, 1.8),
    pilot: swatch(c.signal, 1, 0, 1.08),
    field: { ...swatch(c.line, 0.87, 0, 0.37), opacity: c.opacity },
    haze: { ...swatch(c.line, 1, 0, 0.49), opacity: 0.43 },
  } satisfies Record<Coating, unknown>;
}
/** @param c - Enamel pigment, age and seed. @param lod - Requested level.
 * @returns A shared surface map and a per-point wash. U advances along a
 * panel, V up the wall or down the long axis of a ceiling. Use the same
 * map for every opaque draw; one 256-square image per build at most.
 * Lighting falloff is approximate vertex tint, not a runtime spotlight. */
export function patina(c: MainHangarControls, lod: HangarLod) {
  const n = lod === 0 ? 256 : 128,
    rgba = new Uint8Array(4 * n * n);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const k = j * n + i,
        noise = (u: number) => speck(c.seed, u) - 0.5;
      const brush =
        0.52 * noise(k) +
        0.16 * noise((i >> 1) + (j >> 4) * 512) +
        0.18 * noise((i >> 4) + 333 * (j >> 3));
      const v = Math.min(255, Math.max(0, Math.round(240 + 145 * c.wear * (brush - 0.17))));
      rgba[4 * k] = v;
      rgba[4 * k + 1] = v;
      rgba[4 * k + 2] = v;
      rgba[4 * k + 3] = 255;
    }
  return (b: GeometryBatch) => {
    const points = b.positions,
      uv = new Float32Array((points.length * 2) / 3),
      colors = new Float32Array((points.length * 4) / 3);
    for (const s of b.surfaces) {
      const start = s.firstIndex,
        end = start + s.indexCount;
      const lo = [Infinity, Infinity, Infinity],
        hi = [-Infinity, -Infinity, -Infinity];
      for (let i = start; i < end; i++) {
        const k = 3 * (b.indices[i] ?? NaN);
        for (let a = 0; a < 3; a++) {
          lo[a] = Math.min(lo[a] ?? NaN, points[k + a] ?? NaN);
          hi[a] = Math.max(hi[a] ?? NaN, points[k + a] ?? NaN);
        }
      }
      const span = (j: number) => (hi[j] ?? NaN) - (lo[j] ?? NaN),
        U = span(0) > span(2) ? 0 : 2,
        V = span(1) < 0.12 ? 2 - U : 1;
      const t = (k: number, j: number) =>
        ((points[3 * k + j] ?? NaN) - (lo[j] ?? NaN)) / Math.max(1e-6, span(j));
      const tint = 0.82 + 0.12 * speck(c.seed, Math.round(17 * (lo[0] ?? 0) + 131 * (lo[2] ?? 0)));
      for (let i = start; i < end; i++) {
        const k = b.indices[i] ?? NaN,
          u = t(k, U),
          v = t(k, V),
          y = points[3 * k + 1] ?? NaN,
          z = points[3 * k + 2] ?? NaN;
        uv[2 * k] = 0.004 + 0.992 * u;
        uv[2 * k + 1] = 0.004 + 0.992 * v;
        const low = 0.69 + 0.31 * Math.min(1, Math.max(0, y / 3)),
          edge = span(1) > 2 ? 0.74 + 0.26 * v : 1;
        const wash = c.flightClosed ? 0 : 0.14 * Math.pow(Math.max(0, 0.5 - z / c.depth), 5);
        for (let j = 0; j < 3; j++)
          colors[4 * k + j] = Math.min(1, low * edge * tint + wash * (0.45 + 0.26 * j));
        colors[4 * k + 3] = 1;
      }
    }
    return { colors, surfaceMap: { rgba, width: n, height: n, uv } };
  };
}
