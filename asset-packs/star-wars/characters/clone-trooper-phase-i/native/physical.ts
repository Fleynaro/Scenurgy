import type { SourcePart } from "./native-types";
import type { Controls } from "../recipe";
type Family = "enamel" | "rubber" | "textile" | "alloy" | "optic";
export function finishFamily(p: SourcePart): Family {
  if (p.chart === "visor") return "optic";
  if (p.finish === "iron" || p.id.includes("buckle-tab") || p.chart === "canister") return "alloy";
  if (p.finish === "fabric")
    return ["neck", "liner"].includes(p.chart) && !p.id.includes("torso") && !p.id.includes("hip")
      ? "rubber"
      : "textile";
  return "enamel";
}
const clamp = (a: number, l = 0, h = 1) => Math.min(h, Math.max(l, a));
const smooth = (a: number, b: number, x: number) => {
  const v = clamp((x - a) / (b - a));
  return v * v * (3 - 2 * v);
};
const hash = (x: number, y: number, n: number) => {
  let b = Math.imul(x, 0x1f1f1f1f) ^ Math.imul(y, 0x39658d47) ^ Math.imul(n, 0x1257b5cf);
  b = Math.imul(b ^ (b >>> 16), 0x7feb352d);
  b = Math.imul(b ^ (b >>> 15), 0x846ca68b);
  return ((b ^ (b >>> 16)) >>> 0) / 4294967296;
};
function noise(x: number, y: number, p: number) {
  const i = Math.floor(x),
    j = Math.floor(y);
  let a = x - i,
    b = y - j;
  a = a * a * (3 - 2 * a);
  b = b * b * (3 - 2 * b);
  return (
    (hash(i, j, p) * (1 - a) + hash(i + 1, j, p) * a) * (1 - b) +
    (hash(i, j + 1, p) * (1 - a) + hash(i + 1, j + 1, p) * a) * b
  );
}
const tau = 2 * Math.PI;
/** Measure the chart in metres. The angular stock wraps the circumference of
 * the ellipse and v traverses the actual shell height. The apparent relief
 * therefore does not grow on a large plate or change with texture resolution. */
export function metric(parts: readonly SourcePart[], basis: readonly number[] = [0, 1, 0]) {
  const ylen = Math.hypot(...basis),
    y = basis.map((n) => n / ylen);
  const x = [y[1]!, -y[0]!, 0],
    xl = Math.hypot(...x);
  for (let i = 0; i < 3; i++) x[i] = x[i]! / xl;
  const z = [
    x[1]! * y[2]! - x[2]! * y[1]!,
    x[2]! * y[0]! - x[0]! * y[2]!,
    x[0]! * y[1]! - x[1]! * y[0]!,
  ];
  const lo = [Infinity, Infinity, Infinity],
    hi = [-Infinity, -Infinity, -Infinity];
  for (const p of parts)
    for (let i = 0; i < p.p.length; i += 3)
      for (const [k, q] of [x, y, z].entries()) {
        const d = p.p[i]! * q[0]! + p.p[i + 1]! * q[1]! + p.p[i + 2]! * q[2]!;
        lo[k] = Math.min(lo[k]!, d);
        hi[k] = Math.max(hi[k]!, d);
      }
  const a = (hi[0]! - lo[0]!) * 0.5,
    b = (hi[2]! - lo[2]!) * 0.5;
  return [
    Math.max(0.006, Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)))),
    Math.max(0.006, hi[1]! - lo[1]!),
  ] as const;
}
/** Build tangent normals from procedural *height in micrometres* and linear
 * roughness/metalness independently of albedo luminance. The generated green
 * stencil only selects the chemistry of the field paint; it is not shadow,
 * ambient occlusion, a projected normal map or a normal-from-color filter. */
export function makePhysical(
  p: SourcePart,
  n: number,
  albedo: Uint8Array,
  csize: number,
  edge: Uint8Array | undefined,
  span: readonly [number, number],
  opts: Controls,
) {
  const normal = new Uint8Array(4 * n * n),
    roughMetal = new Uint8Array(4 * n * n),
    height = new Float32Array(n * n);
  const family = finishFamily(p),
    seed = opts.seed + ([...p.id].reduce((v, k) => v + k.charCodeAt(0), 0) % 197);
  const [wide, tall] = span,
    dx = wide / n,
    dy = tall / n;
  const weft = Math.max(0.00165, 2.7 * dy),
    warp = Math.max(0.00135, 2.8 * dx),
    rings = Math.max(0.0034, 2.9 * dy);
  for (let iy = 0; iy < n; iy++)
    for (let ix = 0; ix < n; ix++) {
      const i = iy * n + ix,
        at = i * 4,
        u = (ix + 0.5) / n,
        v = (iy + 0.5) / n,
        xx = u * wide,
        yy = v * tall;
      const ci = Math.floor(v * csize) * csize + Math.floor(u * csize),
        e = (edge?.[ci] ?? 0) / 255;
      const green = albedo[4 * ci + 1]! - albedo[4 * ci]! > 8;
      const fine = noise(xx / Math.max(0.0012, dx * 2.7), yy / Math.max(0.0012, dy * 2.7), seed);
      const mid = noise(xx / 0.008, yy / 0.008, seed + 21),
        coarse = noise(xx / 0.024, yy / 0.024, seed + 35);
      const w = opts.wear,
        chip = w * smooth(0.62, 0.85, 0.66 * mid + 0.2 * coarse + 0.14 * fine + e * 0.28);
      let h = 0,
        r = 0.47,
        m = 0.02;
      if (family === "enamel") {
        h =
          10 * (fine - 0.5) + 3 * (mid - 0.5) + (green ? 28 : 0) + 9 * coarse - 63 * chip - 22 * e;
        r = (green ? 0.475 : 0.395) + 0.07 * (mid - 0.5) + chip * 0.27 + e * 0.13;
        if (
          p.chart === "helmet" &&
          ((p.id === "helmet-crown" && v > 0.597 && v < 0.619) ||
            (p.id === "faceplate" && v < 0.059))
        ) {
          r = 0.48 + 0.13 * mid;
          m = 0.27 + 0.14 * fine;
          h += 11;
        }
        if (p.id === "dorsal-fin") r += 0.032;
        if (p.chart === "boot" || p.chart === "shin") r += 0.045 * w;
      } else if (family === "rubber") {
        const mould =
          p.chart === "neck"
            ? Math.cos((tau * yy) / rings)
            : Math.sin((tau * (xx * 0.82 + yy * 0.43)) / Math.max(0.0028, 2.9 * dx));
        h = 58 * mould + 28 * (fine - 0.5) - 10 * e;
        r = 0.72 + 0.1 * (fine - 0.5) + 0.055 * mid;
        m = 0.001;
      } else if (family === "textile") {
        const a = (tau * xx) / warp,
          b = (tau * yy) / weft;
        h =
          40 * Math.cos(a) * (0.65 + 0.35 * Math.cos(b * 0.5)) +
          48 * Math.cos(b) * (0.65 - 0.35 * Math.cos(a * 0.5)) +
          22 * (fine - 0.5);
        r = 0.87 + 0.065 * (fine - 0.5);
        m = 0;
      } else if (family === "alloy") {
        const brush = Math.sin((tau * yy) / Math.max(0.0013, dy * 2.7) + mid * 0.75);
        h = 18 * brush + 9 * (fine - 0.5) - 26 * chip;
        r = 0.37 + 0.09 * (fine - 0.5) + 0.13 * chip;
        m = 0.8 - 0.32 * chip;
      } else {
        const hair = Math.abs(
          Math.sin((tau * (xx * 0.19 + yy)) / Math.max(0.0027, dy * 3.2) + mid * 0.52),
        );
        const line = (1 - smooth(0.01, 0.17, hair)) * smooth(0.69, 0.85, mid) * w;
        h = 1.5 * (fine - 0.5) - 11 * line;
        r = 0.19 + 0.015 * (coarse - 0.5) + 0.09 * line;
        m = 0;
      }
      height[i] = h * 1e-6;
      roughMetal[at] = 255;
      roughMetal[at + 1] = Math.round(255 * clamp(r));
      roughMetal[at + 2] = Math.round(255 * clamp(m));
      roughMetal[at + 3] = 255;
    }
  const get = (x: number, y: number) =>
    height[Math.max(0, Math.min(n - 1, y)) * n + ((x + n) % n)]!;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = -(get(i + 1, j) - get(i - 1, j)) / (2 * dx),
        y = -(get(i, j + 1) - get(i, j - 1)) / (2 * dy),
        l = Math.hypot(x, y, 1),
        k = 4 * (j * n + i);
      normal[k] = Math.round(127.5 * (1 + x / l));
      normal[k + 1] = Math.round(127.5 * (1 + y / l));
      normal[k + 2] = Math.round(127.5 * (1 + 1 / l));
      normal[k + 3] = 255;
    }
  return { width: n, height: n, normal, roughMetal };
}
