import type { GalleryValues } from "@scenurgy/asset-sdk";
import { Draft, type V, type Skin, type Level } from "@scenurgy/asset-sdk/skinned-mesh";
import { parseSymbol } from "@scenurgy/contracts";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
export const key = (id: string) => parseSymbol("animals:" + id, "/animals");
export const sides = [
  [-1, "right"],
  [1, "left"],
] as const;
/** Right-handed +Y up, +Z forward, anatomical left on +X. */
export const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
export const mix = (a: V, b: V, t: number): V => add(mul(a, 1 - t), mul(b, t));
/** @param t - Unbounded blend coordinate. @returns A clamped C1 fade. */
export const fade = (t: number) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};
const cross = ([x, y, z]: V, [a, b, c]: V): V => [y * c - z * b, z * a - x * c, x * b - y * a];
function unit(v: V) {
  const n = Math.hypot(...v);
  if (n < 1e-10) throw Error("Degenerate anatomical frame");
  return mul(v, 1 / n);
}
/** @param hex - Packed sRGB. @returns Linear pigment for a neutral substrate;
 * dark coats depend on the linear toe in the IEC transfer curve. */
export function rgb(hex: number): V {
  function channel(n: number) {
    const v = (n & 255) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }
  return [channel(hex >> 16), channel(hex >> 8), channel(hex)];
}
/** Stock, dry microsurface roughness and near detail. Vertex pigments share
 * a draw but actual underlying tissues retain distinct identities. */
const stock = {
  fur: ["keratin", 0.86, "fibres"],
  plume: ["keratin", 0.73, "fibres"],
  scale: ["integument", 0.55, "grain"],
  horn: ["keratin", 0.49, "grain"],
  eye: ["ocular", 0.16],
  nose: ["skin", 0.34, "grain"],
  oral: ["mucosa", 0.35],
  tooth: ["enamel", 0.25],
  leather: ["hide", 0.57, "grain"],
  cloth: ["textile", 0.84, "weave"],
  fitting: ["metal", 0.29],
} as const;
export type Stock = keyof typeof stock;
export const materials = Object.entries(stock).map(([id, [substance]]) => ({ id, substance }));
export const finish = (id: string) => key("finish." + id);
/** @param level - Only the near projection carries a comb chart.
 * @param p - Admitted Gallery controls. Longer furnishings scatter more
 * diffusely; the dense, short base coat still takes a broad moving highlight.
 * Pigment comes from the skin, never from an incident light or the preset. */
export function palette(level: number, p: GalleryValues): Record<string, GalleryFinish> {
  const length = typeof p.fluff === "number" ? p.fluff : 0;
  const depth = typeof p.undercoat === "number" ? p.undercoat : 0;
  const nap = 0.12 + 0.84 * Math.max(length, depth * 0.65);
  const variation = typeof p.variation === "number" ? p.variation : 0;
  return Object.fromEntries(
    Object.entries(stock).map(([id, [, roughness, kind]]) => [
      finish(id),
      {
        rgb: 0xffffff,
        roughness: id === "fur" ? 0.53 + nap * 0.27 : roughness,
        metallic: id === "fitting" ? 0.82 : 0,
        ...(level === 0 && kind
          ? {
              detail:
                id === "fur"
                  ? { kind, strength: 0.55 + variation * 0.36, nap }
                  : { kind, strength: kind === "fibres" ? 0.15 : 0.47 },
            }
          : {}),
      },
    ]),
  );
}
/** Absolute centre, two radii in metres and parent-first skin bone. */
export type Ring = readonly [V, number, number, string];
type Pigment = V | ((t: number, x: number, y: number, point: V) => V);
export type Morph = (point: V, t: number, x: number, y: number) => Readonly<Record<string, V>>;
type Counts = readonly [number, number, number];
interface Options {
  /** Coarsest visible level. */ last?: Level;
  /** Radial samples and longitudinal subdivisions per interval. */ sides?: Counts;
  steps?: Counts;
  /** Fix the slice normal, or follow the spine. */ axis?: V;
  /** Project this direction onto each ring to define local width. */ width?: V;
  /** Sparse deformation before skinning. */ morph?: Morph;
  /** Inclusive station domain for separate optical owners on one sweep. */ segment?: readonly [
    number,
    number,
  ];
  /** Relative displacement along radial vectors. */ relief?: (t: number, angle: number) => number;
}
/** Cubic Hermite interpolation with monotone endpoint slopes. Prevents
 * the characteristic Catmull-Rom negative taper on a narrowing tail tip. */
function spline(a: number, b: number, c: number, d: number, t: number) {
  const slope = (x: number, y: number) => (x * y <= 0 ? 0 : (2 * x * y) / (x + y));
  return (
    b + (c - b) * fade(t) + t * (1 - t) * ((1 - t) * slope(b - a, c - b) - t * slope(c - b, d - c))
  );
}
/** @param a - Proximal joint. @param b - Distal joint. @param t - Interval. */
function bind(a: string, b: string, t: number): Skin {
  const u = fade(t);
  return a === b
    ? a
    : [
        [a, 1 - u],
        [b, u],
      ];
}
export class Anatomy extends Draft {
  readonly soles = new Map<string, V>();
  readonly mounts = new Map<string, V>();
  private lo: V = [0, 0, 0];
  private hi: V = [0, 0, 0];
  /** @param trunk - Root centre. @param hull - Trunk collision size; not optical
   * geometry. @param stature - Length for motion paths. @param mass - Kilograms.
   * @param swept - Regular lofts provide a ring grid; welded imports do not. */
  constructor(
    readonly trunk: V,
    readonly hull: V,
    readonly stature: number,
    readonly mass: number,
    swept = true,
  ) {
    super(swept ? ["fur", "plume"] : []);
    this.joint("root", null, trunk);
    this.group("body", "body", null, trunk);
    this.cover(trunk, mul(hull, 0.5));
  }
  /** @param c - Datum. @param r - Half-extents at an anatomical station. */
  cover(c: V, r: V) {
    const a = sub(c, r),
      b = add(c, r);
    this.lo = [Math.min(a[0], this.lo[0]), Math.min(a[1], this.lo[1]), Math.min(a[2], this.lo[2])];
    this.hi = [Math.max(b[0], this.hi[0]), Math.max(b[1], this.hi[1]), Math.max(b[2], this.hi[2])];
  }
  /** Keep the construction envelope independent of tessellation and clips. */
  get bounds() {
    const extra = mul([1, 1, 1], 0.08 * this.stature);
    return { min: sub(this.lo, extra), max: add(this.hi, extra) };
  }
  /** @param id - Occurrence. @param type - Vocabulary. @param parent - Owner.
   * @param stock - Substrate. @param color - Linear colour field. @param rings -
   * Anatomical spine. @param o - Sampling, deformation, LOD, segmentation.
   * d(angle) × d(distance) points outward when the transverse width rotates
   * toward tangent × width. This remains true even on reflected anatomy. */
  loft(
    id: string,
    type: string,
    parent: string,
    stock: Stock,
    color: Pigment,
    rings: readonly Ring[],
    o: Options = {},
  ) {
    const end = rings.length - 1,
      [start, stop] = o.segment ?? [0, end];
    function ring(i: number) {
      const value = rings[Math.max(0, Math.min(end, i))];
      if (!value) throw Error("Missing ring " + id);
      return value;
    }
    for (const [point, w, h] of rings) {
      const r = Math.max(w, h) * 1.1;
      this.cover(point, [r, r, r]);
    }
    this.part(
      id,
      type,
      parent,
      ring(Math.floor((start + stop) / 2))[0],
      stock,
      o.last ?? 2,
      (mesh, lod) => {
        const sides = (o.sides ?? [16, 10, 6])[lod],
          steps = (o.steps ?? [3, 2, 1])[lod],
          guide = o.width ?? [1, 0, 0];
        let pole = -1;
        mesh.grid(
          sides,
          (stop - start) * steps,
          (u, v) => {
            const index = start + v * (stop - start),
              i = Math.min(end - 1, Math.floor(index)),
              f = index - i;
            const [a, b, c, d] = [ring(i - 1), ring(i), ring(i + 1), ring(i + 2)] as const;
            const t = index / end,
              angle = u * Math.PI * 2;
            const axis = o.axis ?? mix(sub(c[0], a[0]), sub(d[0], b[0]), f);
            const vertical = unit(cross(axis, guide)),
              horizontal = unit(cross(vertical, axis));
            const width = spline(a[1], b[1], c[1], d[1], f),
              height = spline(a[2], b[2], c[2], d[2], f);
            const get = (j: 0 | 1 | 2) => spline(a[0][j], b[0][j], c[0][j], d[0][j], f);
            const center: V = [get(0), get(1), get(2)];
            // One vertex per pole. Grid skips the zero-area half-quad at the seam.
            const tip = !width && !height;
            if (tip && u !== 0) return pole;
            const x = tip ? 0 : Math.cos(angle),
              y = tip ? 0 : Math.sin(angle),
              k = 1 + (o.relief?.(t, angle) ?? 0);
            const point = add(
              center,
              add(mul(horizontal, k * x * width), mul(vertical, k * y * height)),
            );
            const vertex = mesh.vertex(
              point,
              bind(b[3], c[3], f),
              o.morph?.(point, t, x, y),
              typeof color === "function" ? color(t, x, y, point) : color,
            );
            if (tip) pole = vertex;
            return vertex;
          },
          true,
        );
      },
    );
  }
  /** @param id - Occurrence. @param type - Anatomy. @param parent - Owner.
   * @param material - Stock. @param color - Linear tint. @param at - Centre.
   * @param r - XYZ radii. @param bone - Carrier. @param opt - LOD and morphs. */
  oval(
    id: string,
    type: string,
    parent: string,
    material: Stock,
    color: Pigment,
    at: V,
    r: V,
    bone: string,
    opt: Options = {},
  ) {
    const rings: Ring[] = [];
    for (let i = 0; i <= 6; i++) {
      const a = (i * Math.PI) / 6,
        s = i === 0 || i === 6 ? 0 : Math.sin(a);
      rings.push([add(at, [0, 0, -r[2] * Math.cos(a)]), s * r[0], s * r[1], bone]);
    }
    this.loft(id, type, parent, material, color, rings, {
      sides: [12, 8, 5],
      steps: [2, 1, 1],
      ...opt,
    });
  }
}
