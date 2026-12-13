import type { Controls, Detail } from "./controls";
import { previewSpeck } from "../../shared/preview-sky";

/** A shared, neutral albedo chart for mechanical panel seams and surface
 * grain. The input cannot inspect lamps, parked craft or scene geometry.
 * Those affect the rendered image, not the deck's material. */
export function deckChart(c: Pick<Controls, "width" | "depth" | "seed">, lod: Detail) {
  const n = lod === 0 ? 512 : 256;
  const rgba = new Uint8Array(4 * n * n);
  const joint = (value: number, span: number) => Math.abs(value - Math.round(value / span) * span);
  const w = c.width / 2,
    d = c.depth / 2;
  for (let row = 0; row < n; row++) {
    const z = ((row + 0.5) / n) * c.depth - d;
    for (let col = 0; col < n; col++) {
      const x = ((col + 0.5) / n) * c.width - w;
      const grit = previewSpeck(c.seed, row * n + col) * 0.09;
      // The compressed seal material between plates is darker than the
      // metal itself. This is pigment contrast, not a shadow at the joint.
      const seal = joint(x, 3.5) < 0.04 || joint(z, 3.5) < 0.04;
      const tone = Math.round(255 * (seal ? 0.48 + grit * 0.5 : 0.57 + grit));
      const i = (row * n + col) * 4;
      rgba[i] = rgba[i + 1] = rgba[i + 2] = tone;
      rgba[i + 3] = 255;
    }
  }
  return (positions: Float32Array) => {
    const uv = new Float32Array((positions.length * 2) / 3);
    for (let v = 0, j = 0; v < positions.length; v += 3, j += 2) {
      uv[j] = Math.min(1, Math.max(0, 0.5 + (positions[v] ?? NaN) / c.width));
      uv[j + 1] = Math.min(1, Math.max(0, 0.5 + (positions[v + 2] ?? NaN) / c.depth));
    }
    return { uv, width: n, height: n, rgba };
  };
}

/** Fade the scattered light out well before it hits the floor. Per-vertex
 * alpha preserves the distinct lens colour even when haze is disabled. */
export function beamFade(c: Controls, xyz: Float32Array) {
  const colors = new Float32Array((xyz.length * 4) / 3);
  for (let v = 0, i = 0; v < xyz.length; v += 3, i += 4) {
    const f = Math.max(0, Math.min(1, (c.height + (xyz[v + 1] ?? NaN)) / (c.height - c.drop)));
    colors[i] = colors[i + 1] = colors[i + 2] = 1;
    colors[i + 3] = f ** 2;
  }
  return colors;
}
