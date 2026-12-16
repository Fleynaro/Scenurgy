import type { Vec3 } from "@scenurgy/contracts";
import { loft, quad, type Finish, type LoftStock } from "./loft";
import { cruises, plan } from "./profiles";
import { point, stationAt, type Detail } from "./surface";

/** A drawing chart maps (crosswise distance, perpendicular rise, Z) to
 * attachment points, accounting for sweep, curvature and station changes. */
type Chart = (u: number, rise: number, z: number) => Vec3;

export interface Shape {
  /** Independent near tessellation multiplier; no effect on part selection. */
  resolution: number;
  /** Height factor for the curved pressure domes. */
  relief: number;
  /** Fraction of lights switched on, 0..1. */
  occupancy: number;
  /** Stable seed; no global random state shared between draws. */
  seed: number;
  /** Extra outward rake at the fin tips, in drawing units. */
  rake: number;
}

const spine = cruises["mc80-liberty"].stations;
const pi = Math.PI;
const sq = (x: number) => x * x;
const clamp = (a: number) => Math.min(1, Math.max(0, a));

/** @param theta - Radians from the starboard equator, towards the crown.
 * @returns Local attachment chart. Tangent distance is converted to an angle
 * at the local (not average) radius, so domes follow the bow taper. */
function stationChart(theta: number): Chart {
  return (u, rise, z) => {
    const row = stationAt(spine, z);
    const radius = Math.hypot(row[1] * Math.sin(theta), row[2] * Math.cos(theta));
    const a = theta - u / radius;
    const v = point(row, a);
    const nx = Math.cos(a) / row[1],
      ny = Math.sin(a) / (Math.sin(a) > 0 ? row[2] : row[3]);
    const d = rise / Math.hypot(nx, ny);
    return [v[0] + d * nx, v[1] + d * ny, z];
  };
}

/** Smooth root-to-tip sweep, zero inside the shoulder. */
function retreat(x: number, rake: number) {
  const s = clamp((x - 12) / 17.4);
  return rake * sq(s) * (3 - 2 * s);
}

/** @param u - Absolute span from centre.
 * @param z - Longitudinal position before optional rake.
 * @returns Half thickness of a softly pinched elliptical wing. */
function depth(u: number, z: number) {
  const [, lead, back, height] = stationAt(plan, u);
  const cosine = (2 * z + back - lead) / (lead + back);
  return height * Math.sqrt(clamp(1 - sq(cosine)));
}

/** Flatten the leading shoulder where it joins the fuselage, then stretch
 * the outer half span into a distinct fin. Both detail and support use
 * this one continuous map, so rake cannot detach the wingtip trim. */
function extend(span: number) {
  const s = Math.max(0, Math.abs(span) - 12);
  return span + Math.sign(span) * s * s * 0.0118;
}

/** Elliptic fin with a swept leading edge; the transverse web is a closed
 * solid, not a sheet with a line around it. Upper and lower dome charts
 * inherit this precise surface even for an exaggerated sweep. */
function wingChart(x: number, face: number, rake: number): Chart {
  return (u, rise, z) => {
    const v = x + u * face,
      span = Math.abs(v);
    return [extend(v), face * (depth(span, z) + rise), z - retreat(span, rake)];
  };
}

type Blister = readonly [
  midZ: number,
  length: number,
  radius: number,
  height: number,
  lean?: number,
];
type Pod = readonly [theta: number, ...Blister];

/** Crown/keel and longitudinal flank ridges. The larger volumes are present
 * at all distances. Each row is an attachment and footprint, not world XYZ;
 * this keeps a continuous shoulder line across beam and rake edits. */
const major: readonly Pod[] = [
  // The crown is an overlapping pair, with the trailing end captured by
  // the separate mantle. Two shorter shoulders interrupt the long rhythm.
  [1.55, 17.7, 26.5, 3.61, 2.51, 0.41],
  [1.58, -5.74, 23, 4.41, 2.69, -0.15],
  [1.58, 34.2, 15.4, 1.8, 1.05, 0.08],
  [1.12, 1.91, 19.71, 2.27, 1.58, 0.09],
  [2.04, -1.8, 25.7, 2.45, 1.93, -0.63],
  [0.84, -13.7, 19.1, 2.14, 1.89, 0.22],
  [2.35, -17.75, 24.9, 2.4, 1.61, -0.55],
  [4.57, -13.8, 38.5, 3.74, 2.46, 0.23],
  [4.72, 17.1, 28.6, 2.09, 1.56, 0.82],
  [5.25, -3.1, 25.2, 2.74, 1.48, 0.47],
  [4.09, -6.8, 25.8, 2.72, 1.85, -0.65],
];
const minor: readonly Pod[] = [
  [1.02, 21.61, 17.25, 1.49, 1.17, 0.21],
  [2.17, 22, 12.9, 0.99, 0.84, -0.48],
  [0.61, 8.75, 13.7, 1.24, 1.05, 0.11],
  [2.59, 9.5, 15.3, 1.31, 1.37, -0.47],
  [0.6, 28.7, 10.95, 0.79, 0.55, -0.12],
  [2.47, 26.1, 13, 0.77, 0.57, 0.38],
  [0.88, -30.8, 12.8, 1.14, 0.71],
  [2.27, -29, 8.31, 1.26, 0.77],
  [1.2, 38.15, 5.91, 0.49, 0.39],
  [1.92, 39.04, 4.4, 0.66, 0.38],
  [3.68, 6.4, 17, 1.5, 1.17],
  [5.78, 8.9, 19.3, 1.38, 1.28],
  [4.27, 23, 11.8, 1.14, 1.07],
  [5.12, 19.9, 13.1, 0.93, 0.78],
  [4.09, -27.1, 10, 0.83, 0.85],
  [5.31, -28, 12.9, 0.99, 0.87],
  [2.93, 34, 9.6, 0.47, 0.36],
  [0.37, 39.8, 5.2, 0.48, 0.28],
  [0.98, 33.1, 6.8, 0.77, 0.55],
  [2.42, 37, 5.46, 0.67, 0.53],
  [1.12, -15.6, 8.28, 0.48, 0.37],
  [2.02, -15.76, 10.17, 0.48, 0.46],
  [1.28, 30.4, 6.61, 0.47, 0.43],
  [1.74, 4.7, 8.6, 0.8, 0.47],
  [5.77, -22.51, 12.88, 0.87, 0.79],
  [3.6, -17.57, 9.22, 0.88, 0.79],
];

/** Continuous hull fields, lighting apertures and wing relief. */
export class Shell {
  /** @param stock - Shared, indexed finish collector.
   * @param lod - 0 near, 1 mid, 2 silhouette.
   * @param shape - Resolved gallery controls. */
  constructor(
    private stock: LoftStock,
    private lod: Detail,
    private shape: Shape,
  ) {}
  /** @param near - Standard near count. @param mid - Mid count.
   * @param far - Far count. @returns Sample count for a visible patch. */
  private n(near: number, mid: number, far: number) {
    return this.lod === 0
      ? Math.max(4, Math.round(near * this.shape.resolution))
      : this.lod === 1
        ? mid
        : far;
  }
  /** @param key - Immutable group/row index. @returns Repeatable scalar [0,1). */
  private random(key: number) {
    let h = Math.imul(key ^ this.shape.seed, 0x9e3779b1);
    h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  /** Longitudinal lobes have asymmetric teardrop cross sections. The foot
   * sinks into the supporting chart; the displaced belly never floats at the
   * taper. Sculpted silhouettes persist without the near access seams.
   * @param owner - Stable semantic range. @param chart - Supporting skin.
   * @param spec - Normalized footprint. @param material - Procedural stock.
   * @param small - Lower sampling for narrow service blisters. */
  private dome(owner: string, chart: Chart, spec: Blister, material: Finish, small = false) {
    const [at, len, r, high, lean = 0] = spec;
    const h = high * this.shape.relief;
    // Different nose and heel shapes are authored per footprint. The short
    // noses on service covers are more nearly blunt than crown sections.
    const blunt = small ? 0.84 : 0.56 + 0.28 * Math.abs(Math.sin(at));
    const rake = 0.142 * Math.cos(len * 0.91);
    const sink = small ? 0.16 : 0.085 + 0.15 * Math.abs(Math.cos(at * 0.3));
    const rows = small ? this.n(9, 6, 4) : this.n(16, 9, 6);
    const angles = small ? this.n(12, 8, 6) : this.n(22, 14, 8);
    const pointOnDome = (u: number, t: number, gap = 0): Vec3 => {
      // The fourth-power profile extends the cylindrical middle without
      // turning the crown into a rigid tube. Different stems share a chart.
      const width =
        Math.pow(Math.max(0.00001, 1 - u * u * (0.6 + 0.4 * u * u)), 0.5 * blunt) * (1 + rake * u);
      return chart(
        lean * u + (r * width + gap) * Math.cos(t),
        h * (width * Math.sin(t) - sink) + gap * Math.sin(t),
        at + 0.5 * len * u,
      );
    };
    this.stock.add(
      owner,
      material,
      loft(rows, angles, (a, t) => pointOnDome(Math.sin((a - 0.5) * 3.125), t)),
    );
    // Windows on raised longitudinal lobes give a scale cue even on top
    // views, where the equatorial galleries are lost behind the shoulders.
    if (small || this.lod === 2 || h < 0.7) return;
    for (const sign of [1, -1]) {
      const seed = Math.round(len * 19 + at * 721 + sign * 13);
      for (let i = 0; i < 3; i++) {
        const start = -0.73 + i * 0.44 + this.random(seed + 10 * i) * 0.18;
        const a = 0.42 + 0.22 * this.random(seed + 10 * i + 3);
        const t = sign < 0 ? pi - a : a;
        const dt = 0.056 / h;
        const p = (u: number, q: number) => pointOnDome(u, t + q, 0.055);
        const du = 0.37 / len;
        const count = 3 + Math.floor(this.random(seed + 10 * i + 6) * 6);
        // Pane clusters are cut into a dark narrow inset, not fixed decals
        // baked on a straight strip. Segment the reveal with the glazing.
        for (let j = 0; j < count; j++) {
          const v = start + j * du;
          if (v > 0.83) break;
          const q = (u: number, a: number) => pointOnDome(u, t + a, 0.035);
          this.stock.add(
            owner + "-gasket",
            "inset",
            quad(q(v, -dt), q(v, dt), q(v + du, dt), q(v + du, -dt)),
          );
          if (this.random(seed + 10 * i + j) > this.shape.occupancy) continue;
          this.stock.add(
            owner + "-port",
            "window",
            quad(
              p(v + 0.18 * du, -0.53 * dt),
              p(v + 0.18 * du, 0.53 * dt),
              p(v + 0.82 * du, 0.53 * dt),
              p(v + 0.82 * du, -0.53 * dt),
            ),
          );
        }
      }
    }
  }
  /** Stuttered light strips are actual little panes on the same skin. Avoid
   * the open aperture, and never leave floating emissive lines on Far.
   * @param face - Radians from the starboard equator.
   * @param index - Deterministic source of lit and unlit grouping. */
  private promenade(face: number, index: number) {
    const row = stationChart(face);
    const owner = "viewports-" + String(index);
    const starboard = Math.cos(face) > 0;
    let z = -38 + 1.75 * this.random(830 * index);
    for (let g = 0; z < 47.4; g++) {
      const key = index * 32768 + g * 137;
      const n = 3 + Math.floor(this.random(key) * 10);
      const dz = 0.158 + 0.088 * this.random(key + 3);
      const lateral = 0.29 * (this.random(key + 5) - 0.5);
      const h = 0.054 + 0.03 * this.random(key + 6);
      for (let i = 0; i < n; i++) {
        z += dz;
        if (
          z > 47.5 ||
          (starboard && z > 25 && z < 35.5) ||
          this.random(key + 12 + i) > this.shape.occupancy
        )
          continue;
        const e = z + 0.56 * dz;
        const v = (u: number, s: number) => row(lateral + u, 0.031, s);
        this.stock.add(owner, "window", quad(v(-h / 2, z), v(-h / 2, e), v(h / 2, e), v(h / 2, z)));
      }
      z += 0.47 + this.random(key + 8) * 2.31;
    }
  }
  /** Append relief in effectively constant time for the selected LOD. */
  build() {
    const { stock, shape, lod } = this;
    major.forEach(([a, ...b], i) => {
      this.dome("dome-" + String(i), stationChart(a), b, i % 3 === 1 ? "plate" : "paint");
    });
    if (lod !== 2) {
      minor.forEach(([a, ...b], i) => {
        this.dome("fairing-" + String(i), stationChart(a), b, i % 3 ? "plate" : "ceramic", true);
      });
      if (lod === 0) {
        // Stagger smaller inspection covers about alternating support lanes.
        for (let i = 0; i < 62; i++) {
          const z = -36 + 78 * this.random(i * 41);
          const a =
            (i % 2 === 0 ? 0.36 : 2.75) +
            (this.random(i * 41 + 1) - 0.5) * 0.47 +
            (i % 4 >= 2 ? Math.PI : 0);
          if (Math.cos(a) > 0 && z > 23 && z < 37) continue;
          const radius = 0.16 + 0.35 * this.random(i * 41 + 2);
          this.dome(
            "cover-" + String(i),
            stationChart(a),
            [z, radius * (2.2 + this.random(i * 41 + 3) * 3), radius, radius * 0.64],
            i % 4 ? "plate" : "ceramic",
            true,
          );
        }
      }
      const rows =
        lod === 0 ? [-0.49, -0.28, -0.09, 0.01, 0.068, 0.174, 0.314, 0.405] : [-0.28, 0.01, 0.174];
      rows.forEach((a, i) => {
        this.promenade(a, i);
        this.promenade(pi - a, 9 + i);
      });
    }
    for (const side of [-1, 1]) {
      const name = side < 0 ? "port-wing" : "starboard-wing";
      const knots = plan.flatMap(([x], i) => {
        const next = plan[i + 1];
        const divisions = next ? this.n(4, 2, 1) : 1;
        return Array.from(
          { length: divisions },
          (_, k) => x + (((next?.[0] ?? x) - x) * k) / divisions,
        );
      });
      stock.add(
        name,
        "paint",
        loft(
          knots,
          this.n(40, 22, 10),
          (x, t) => {
            const [, lead, back, h] = stationAt(plan, x);
            return [
              side * extend(x),
              h * Math.sin(t),
              (lead - back) / 2 + ((lead + back) / 2) * Math.cos(t) - retreat(x, shape.rake),
            ];
          },
          side > 0,
        ),
      );
      // Rear-facing stair of nacelle-like cap fairings, with support lobes
      // also visible below when flying under the ship.
      for (const face of [-1, 1]) {
        const fin = face === 1 ? name + "-upper" : name + "-belly";
        const bulges: readonly (readonly [number, ...Blister])[] = [
          [14.54, -14.2, 21.72, 1.87, 1.62, 0.32],
          [17.26, -26.48, 12.8, 1.14, 0.92, 0.24],
          [21.14, -21.6, 12.84, 1.36, 1.23, -0.19],
          [27.74, -27.63, 13.54, 1.13, 0.97, 0.12],
          [24.55, -25.81, 11.84, 0.68, 0.67, 0.14],
          [19.82, -14.33, 5.95, 0.65, 0.58, 0.12],
          [14.57, -29.81, 7.96, 0.83, 0.81, 0.09],
          [23.8, -17.8, 4.2, 0.8, 0.67, 0.15],
          [26.39, -24.6, 10.82, 0.51, 0.45, 0.1],
          [16.81, -16.51, 5.46, 0.51, 0.43, 0.1],
          [19.79, -31.11, 4.21, 0.69, 0.54, 0.04],
          [18.24, -13.33, 2.73, 0.55, 0.65, 0.05],
          [22.75, -29.79, 7.51, 0.37, 0.39, 0.07],
        ];
        bulges.slice(0, lod === 2 ? 4 : lod === 1 ? 6 : 13).forEach(([x, z, l, r, h, k], i) => {
          const shift = i === 3 ? 0 : (face === -1 ? -0.67 : 0) + 1.17 * side * Math.sin(i * 2.7);
          this.dome(
            fin + "-" + String(i),
            wingChart(side * x, face, shape.rake),
            [z + shift, l, r, h * (face === 1 ? 1 : 0.77), (k ?? 0) * side * face],
            i % 3 ? "plate" : "ceramic",
            i >= 4,
          );
        });
      }
      // A vertically wrapped tip runner, with a secondary outer flange,
      // projects past the trailing edge rather than ending on the flat skin.
      const tip = wingChart(27.74 * side, 1, shape.rake);
      stock.add(
        name + "-tip",
        "plate",
        loft(this.n(21, 12, 7), this.n(21, 12, 8), (u, t) => {
          const c = Math.sin(3.13 * (u - 0.5)),
            w = Math.pow(1 - c * c, 0.35);
          const [x, , z] = tip(w * Math.cos(t) * 1.23, 0, -26.85 + c * 10.62);
          return [x, 1.51 * w * Math.sin(t), z];
        }),
      );
      if (lod !== 2) {
        const trim = wingChart(29.04 * side, 1, shape.rake);
        stock.add(
          name + "-flange",
          "ceramic",
          loft(this.n(16, 8, 5), this.n(12, 8, 6), (u, t) => {
            const c = Math.sin(3.13 * (u - 0.5)),
              w = Math.pow(1 - c * c, 0.32);
            const [x, , z] = trim(w * Math.cos(t) * 0.43, 0, -27.9 + c * 6.45);
            return [x, 0.69 * w * Math.sin(t), z];
          }),
        );
      }
    }
  }
}
