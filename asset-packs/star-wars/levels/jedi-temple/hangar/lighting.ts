import type { Plan } from "./plan";
import type { Controls, Detail } from "./controls";
import { previewSpeck } from "../../shared/preview-sky";

/** A single inexpensive albedo chart for the whole apron. Coordinates are
 * measured in metres, not texture repeats. The two berths sample the actual
 * pendant stations and occupancy, so switching either off clears its imprint.
 * No shader, runtime lights, shadow maps or extra geometry are needed. */
export function deckChart({ c, berths, lamps, w, d }: Plan, lod: Detail) {
  const n = lod === 0 ? 512 : 256;
  const rgba = new Uint8Array(4 * n * n);
  const r2 = (1.45 * c.radius + c.spread * (c.height - c.drop)) ** 2;
  const amount = Math.min(1, c.gain * 0.83);
  const channel = (shift: number) => ((c.lamp >>> shift) & 255) / 255;
  const tint = [channel(16), channel(8), channel(0)] as const;
  const joint = (value: number, span: number) => Math.abs(value - Math.round(value / span) * span);
  // Only the nearest luminous station matters at a texel: precompute the
  // along-bay squared distance once per scanline instead of per pixel.
  const [west, east] = berths;
  if (!west || !east) throw Error("Parking chart needs two berth datums");
  for (let row = 0; row < n; row++) {
    const z = ((row + 0.5) / n) * c.depth - d,
      dz = z - c.berthShift;
    let nearest = Infinity;
    for (const station of lamps) nearest = Math.min(nearest, (z - station.pose.position[2]) ** 2);
    for (let col = 0; col < n; col++) {
      const x = ((col + 0.5) / n) * c.width - w;
      const berth = x < 0 ? west : east,
        dx = Math.abs(x - berth.at[0]);
      const edge = Math.min(w - Math.abs(x), d - Math.abs(z));
      const smudge = berth.occupied
        ? 1 -
          0.72 / (1 + (dx / 2.18) ** 4 + ((dz + 1) / 6.55) ** 6) -
          0.23 / (1 + (dx / 6.5) ** 6 + ((dz + 3.6) / 2.1) ** 4)
        : 1;
      const attenuation = 0.32 + 0.68 * Math.min(1, edge / 4.6);
      const grit = previewSpeck(c.seed, row * n + col) * 0.09;
      const jointCut = joint(x, 3.5) < 0.04 || joint(z, 3.5) < 0.04 ? 0.83 : 1;
      const scuff = joint(x, 1.75) < 0.064 ? 0.11 : 0;
      const spill = amount / (1 + ((nearest + dx * dx) / r2) ** 2);
      const base = (0.54 + grit + scuff) * attenuation * jointCut;
      const i = (row * n + col) * 4;
      for (const k of [0, 1, 2] as const)
        rgba[i + k] = 255 * smudge * Math.min(1, base + spill * tint[k] * 0.46);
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
