import type { Vec3 } from "@scenurgy/contracts";
import type { RoyalControls } from "./parameters";
import type { Add, Skin } from "./skin";
import { mix } from "./skin";

/** Reference tracing, metres at 76 m overall: aft Z, half breadth, centre-line
 * height, crown radius, belly radius and shoulder falloff. The extra samples
 * close to each end round the outlines without dozens of hand-placed ribs.
 * The shoulders flare around the pods aft; a much shallower forward section
 * meets the access hatch. These are artistic estimates, not canonical plans. */
const stations = [
  [-26, 0.14, 5.18, 0.055, 0.055, 0],
  [-25.6, 2.1, 5.18, 0.27, 0.22, 0.15],
  [-24.3, 4.65, 5.25, 0.67, 0.48, 0.28],
  [-21, 7.3, 5.42, 1.11, 0.85, 0.38],
  [-17, 10.9, 5.6, 1.67, 1.29, 0.76],
  [-12, 12.9, 5.68, 2.22, 1.94, 1.67],
  [-7, 12.1, 5.61, 2.49, 2.27, 1.55],
  [-3, 9.2, 5.45, 2.63, 2.46, 0.97],
  [2, 7.25, 5.29, 2.46, 2.44, 0.56],
  [9, 5.76, 5.13, 2.18, 2.19, 0.24],
  [16, 4.5, 4.92, 1.8, 1.86, 0.08],
  [22, 3.35, 4.75, 1.54, 1.81, 0],
  [29, 2.42, 4.61, 1.15, 1.31, 0],
  [34.5, 1.43, 4.47, 0.77, 0.84, 0],
  [37.4, 0.66, 4.4, 0.32, 0.38, 0],
  [37.93, 0.32, 4.4, 0.15, 0.17, 0],
  [38, 0.19, 4.4, 0.085, 0.085, 0],
] as const;
type Station = (typeof stations)[number];
type Axis = 1 | 2 | 3 | 4 | 5;
/** @param a - Earlier section. @param b - Later section. @param k - Ordinate.
 * @returns Physical slope per metre; station spacing shrinks near rounded tips. */
const slope = (a: Station, b: Station, k: Axis) => (b[k] - a[k]) / (b[0] - a[0]);
/** @param i - Index of this sample. @param k - Curve coordinate. @returns C¹ station tangent.
 * The harmonic mean prevents a short, steep tip interval from pulling the
 * long adjoining patch through zero. Local extrema are deliberately level. */
function tangent(i: number, k: Axis) {
  const a = stations[i - 1],
    b = stations[i],
    c = stations[i + 1];
  if (!b) throw new RangeError("Station outside drawing");
  if (!a) return c ? slope(b, c, k) : 0;
  if (!c) return slope(a, b, k);
  const l = slope(a, b, k),
    r = slope(b, c, k);
  return l * r > 0 ? (2 * l * r) / (l + r) : 0;
}
/** @param p - Hull controls. @param z - Physical design station.
 * @returns C¹ interpolated ordinates. Aft and fore tapers must stay positive:
 * interpolation is monotone within each station interval. */
export function section(p: RoyalControls, z: number) {
  const i = stations.findIndex((row) => row[0] >= z);
  const j = Math.max(1, i),
    a = stations[j - 1],
    b = stations[j];
  if (!a || !b || i < 0 || z < stations[0][0]) throw new RangeError("Outside hull stations");
  const d = b[0] - a[0],
    t = (z - a[0]) / d,
    s = t * t * (3 - 2 * t);
  // Hermite basis for values and slopes. The d factor converts d/dz to d/dt.
  const value = (k: Axis) =>
    mix(s, a[k], b[k]) + d * t * (1 - t) * ((1 - t) * tangent(j - 1, k) - t * tangent(j, k));
  const fore = Math.max(0, z / 38),
    nose = fore * fore * (3 - 2 * fore);
  return {
    width: value(1) * (p.beam / 100) * (1 + nose * (p.fullness / 100 - 1)),
    height: value(2) + nose * p.bowLift,
    crown: (value(3) * p.depth) / 100,
    belly: (value(4) * p.depth) / 100,
    fold: value(5),
  };
}
type Section = ReturnType<typeof section>;
/** @param rib - Current hoop. @param z - Longitudinal station. @param u - Circumference fraction.
 * @param reveal - Optional millimetre-scale relief of a joint. @returns Position on the shell.
 * exp(−k x²) draws in upper and lower surfaces away from the keel to make
 * a thin web at the nacelles, leaving a smooth, broad central fuselage. */
function hoop(rib: Section, z: number, u: number, reveal = 0): Vec3 {
  const angle = 2 * Math.PI * u,
    x = Math.cos(angle),
    y = Math.sin(angle);
  return [
    (rib.width + reveal) * x,
    rib.height + y * ((y > 0 ? rib.crown : rib.belly) * Math.exp(-rib.fold * x * x) + reveal),
    z,
  ];
}
/** @param p - Assignment. @param x - Lateral distance. @param z - Section.
 * @returns Dorsal surface under the cockpit, the inverse of the hoop equation. */
function roof(p: RoyalControls, x: number, z: number) {
  const rib = section(p, z),
    f = (x / rib.width) ** 2;
  return rib.height + rib.crown * Math.sqrt(Math.max(0, 1 - f)) * Math.exp(-rib.fold * f);
}
/** @param p - Assignment. @param m - Active finish. @param first - First station.
 * @param end - Last station. @returns Nothing. Sampling every knot at each LOD
 * keeps assembly joins welded in position. Cache hoop parameters for the two
 * differential samples and row centre shared by all circumference vertices. */
function loft(p: RoyalControls, m: Skin, first: number, end: number) {
  const n = m.steps(64, 36, 20);
  for (let i = first; i < end; i++) {
    const a = stations[i],
      b = stations[i + 1];
    if (!a || !b) throw new RangeError("Inverted hull section");
    const rows = new Map<number, Section>();
    m.grid(
      n,
      m.steps(5, 3, 1),
      (u, v) => {
        const z = mix(v, a[0], b[0]);
        let rib = rows.get(v);
        if (!rib) {
          rib = section(p, z);
          rows.set(v, rib);
        }
        return hoop(rib, z, u);
      },
      true,
    );
  }
  for (const [z, sign] of [
    [-26, -1],
    [38, 1],
  ] as const) {
    if ((sign === 1 && end === stations.length - 1) || (sign === -1 && first === 0)) {
      const rib = section(p, z);
      m.disc(n, [0, rib.height, z], (u) => hoop(rib, z, u * sign));
    }
  }
}
/** @param p - Bridge and hull controls. @param add - Visitor for components.
 * @returns Nothing. Each pane is a proper patch over the curved canopy,
 * not a flat card intersecting a dome. Seals remain separate, pickable rims. */
function bridge(p: RoyalControls, add: Add) {
  // An eccentric dome has a shorter forward visor and a longer, softer
  // transition toward the stern. r=1 dives beneath the underlying plate.
  const radius = 5.35 * (p.beam / 100) * (p.bridgeWidth / 100);
  const crown = (p.bridgeHeight / 100) * 2.32;
  const dome = (angle: number, r: number, lift = 0): Vec3 => {
    const x = radius * r * Math.sin(angle),
      forward = r * Math.cos(angle),
      z = -3.75 + forward * (11.9 - 2.3 * forward);
    const h = crown * (1 - r * r) ** 2;
    return [x, roof(p, x, z) + h - 0.065 + lift, z];
  };
  add({
    name: "bridge",
    parent: "shell",
    role: "fairing",
    finish: "silver",
    centre: dome(0, 0),
    draw: (m) => {
      const n = m.steps(64, 36, 20);
      // The small top opening is closed with a planar crown inset. Its
      // 1-cm effective radius is below the smallest visible panel feature.
      m.grid(n, m.steps(22, 12, 7), (u, v) => dome(2 * Math.PI * u, mix(v, 1, 0.001)), true);
      m.disc(n, dome(0, 0), (u) => dome(2 * Math.PI * u, 0.001));
    },
  });
  const arc = (p.visor * Math.PI) / 180,
    step = arc / p.panes;
  for (let i = 0; i < p.panes; i++) {
    const axis = -arc / 2 + (i + 0.5) * step,
      half = (step * (1 - p.mullion / 100)) / 2;
    const key = "bridge.window." + String(i),
      centre = dome(axis, 0.575);
    // Front panes are slightly taller. At the extreme lateral corners they
    // shorten smoothly and keep a chrome margin to the canopy edge.
    const height = 0.105 + 0.032 * Math.cos(axis);
    const pane = (m: Skin, edge: boolean) => {
      const horizontal = m.steps(6, 4, 2),
        vertical = m.steps(8, 5, 3);
      // At workbench viewing distances two nearly parallel patches can
      // quantize to the same depth. Construct a narrow real gasket around
      // the pane, not a dark duplicate face behind the whole window.
      // 't' measures outward distance across the gasket. At t=0 each
      // contour retraces the pane's exact knots; at t=1 it beds into chrome.
      const sample = (x: number, y: number, t: number) =>
        dome(
          axis + x * half * (1 + 0.085 * t),
          0.575 - y * height * (1 + 0.085 * t),
          mix(t, m.steps(0.063, 0.079, 0.11), 0.007),
        );
      if (!edge) {
        m.grid(horizontal, vertical, (u, v) => sample(2 * u - 1, 2 * v - 1, 0));
        return;
      }
      for (const sign of [-1, 1]) {
        // Negative edges must traverse their bevel from the outside in
        // so each patch keeps the same d(angle) × d(-radius) orientation.
        m.grid(1, vertical, (u, v) => sample(sign, 2 * v - 1, sign > 0 ? u : 1 - u));
        m.grid(horizontal, 1, (u, v) => sample(2 * u - 1, sign, sign > 0 ? v : 1 - v));
      }
    };
    add({
      name: key + ".seal",
      parent: "bridge",
      centre,
      role: "gasket",
      finish: "seal",
      through: 1,
      draw: (m) => {
        pane(m, true);
      },
    });
    add({
      name: key,
      parent: "bridge",
      centre,
      role: "pane",
      finish: "glazing",
      draw: (m) => {
        pane(m, false);
      },
    });
  }
}
/** @param p - Admitted ship geometry. @param add - Assembly callback.
 * @returns Nothing. The three sections use shared boundaries, not overlapping hulls. */
export function hull(p: RoyalControls, add: Add) {
  add({
    name: "shell",
    centre: [0, 0, 0],
    role: "shell",
    finish: "silver",
    draw: (m) => {
      loft(p, m, 4, 9);
    },
  });
  add({
    name: "afterbody",
    parent: "shell",
    centre: [0, 5.3, -21],
    role: "afterbody",
    finish: "silver",
    draw: (m) => {
      loft(p, m, 0, 4);
    },
  });
  add({
    name: "prow",
    parent: "shell",
    centre: [0, 5, 22],
    role: "prow",
    finish: "silver",
    draw: (m) => {
      loft(p, m, 9, stations.length - 1);
    },
  });
  bridge(p, add);
  // Four hairline joins trace physical sheet boundaries, not an all-over
  // grunge texture. Their relief is only 9 mm; omit before they alias.
  if (p.panelSeams)
    for (const [i, z] of [-20.2, -9, 12.6, 31.4].entries()) {
      const centre: Vec3 = [0, section(p, z).height, z];
      add({
        name: "joint." + String(i),
        role: "joint",
        finish: "joint",
        centre,
        parent: "shell",
        through: 0,
        draw: (m) => {
          m.grid(
            64,
            1,
            (u, v) => {
              const t = z + (v - 0.5) * 0.04;
              return hoop(section(p, t), t, u, 0.009);
            },
            true,
          );
        },
      });
    }
}
