import {
  curveSamples,
  doorBays,
  side,
  type Car,
  type Pen,
  type V,
  type Paint,
} from "@scenurgy/vehicles-pack/automobiles/coachbuilder";
import type { TenParameters } from "./parameters";

/** @param car - Surveyed coach.
 * @param p - Sill finish and projection.
 * @param s - Flank sign.
 * @param prefix - Semantic side.
 * @returns Nothing. A folded rocker below the narrow door flange stays
 * on the chassis. Turn the extrusion into the real wheel-house mouths
 * instead of terminating a rectangular step in front of the tyre. */
function sill(car: Car, p: TenParameters, s: number, prefix: string) {
  const { d } = car,
    R = d.r + d.gap;
  const paint: Paint =
    p.sideSkirts === "carbon" ? "carbon" : p.sideSkirts === "contrast" ? "accent" : "body";
  const from = d.rear + R + 0.011,
    to = d.front - R - 0.011;
  const kit = p.sideSkirts !== "standard",
    drop = p.rockerDepth / 1000;
  const shape = [
    [0.078, -0.019],
    [0.068, 0],
    [0.063, 0.006],
    [0.022, kit ? 0.034 : 0.01],
    [0.002 - drop, kit ? 0.042 : 0.01],
    [-0.009 - drop, 0.006],
    [-0.004 - drop, -0.074],
  ] as const;
  const point = (t: number, [dy, x]: (typeof shape)[number]): V => {
    const z = from + t * (to - from);
    const lip = Math.min(1, Math.min(t, 1 - t) * 11);
    const inner = d.flank(z, 0.066);
    return [s * (inner + x * (0.55 + 0.45 * lip)), d.floor + dy, z];
  };
  car.add(prefix + "Sill", "RockerPanel", point(0.5, shape[3]), [paint, "rubber"], (m) => {
    const steps = m.level === 2 ? [0, 0.5, 1] : [0, 0.05, 0.12, 0.32, 0.5, 0.68, 0.88, 0.95, 1];
    for (const [i, t] of steps.entries()) {
      const q = steps[i + 1];
      if (q === undefined) break;
      for (const [j, row] of shape.entries()) {
        const next = shape[j + 1];
        if (!next) break;
        m.face(
          j === 1 ? "rubber" : paint,
          [s, j < 3 ? 1 : -1, 0],
          point(t, row),
          point(q, row),
          point(q, next),
          point(t, next),
        );
      }
    }
    for (const t of [0, 1])
      for (const [j, row] of shape.entries()) {
        const next = shape[j + 1];
        if (j > 0 && next)
          m.face(paint, [0, 0, 2 * t - 1], point(t, shape[0]), point(t, row), point(t, next));
      }
  });
}

/** @param car - Resolved car.
 * @param id - Owning door.
 * @param s - Flank sign.
 * @param z - Pull centre in metres.
 * @param lock - Add a key boss only to the front pair.
 * @returns Nothing. Separate dark finger recess, rolled lower lip and
 * paddle. Unwrap the pocket against the shoulder instead of bolting a
 * black box onto a tangent through the centre of the door. */
function pull(car: Car, id: string, s: number, z: number, lock: boolean) {
  const pt = (u: number, v: number, mm: number) =>
    side(car, s, z + 0.073 * u, 0.872 + 0.046 * v, mm / 1000);
  const n: V = [s, 0, 0];
  car.add(
    id + ".handle",
    "DoorHandle",
    pt(0, 0, 9),
    ["rubber", "gunmetal", "plastic", "body"],
    (m) => {
      const quad = (
        finish: Paint,
        a: number,
        b: number,
        width: number,
        depth: number,
        d: number,
      ) => {
        m.face(
          finish,
          n,
          pt(-width, a, depth),
          pt(width, a, depth),
          pt(width, b, d),
          pt(-width, b, d),
        );
      };
      quad("rubber", -0.83, 0.83, 1, 5, 5);
      quad("rubber", -1, -0.82, 0.92, 5, 5);
      quad("rubber", 0.82, 1, 0.92, 5, 5);
      if (m.level === 2) return;
      quad("body", -0.93, -0.56, 0.9, 6, 8);
      quad("plastic", -0.18, 0.8, 0.94, 15, 8);
      quad("gunmetal", 0.79, 0.88, 0.92, 8, 7);
      quad("rubber", -0.34, -0.18, 0.94, 6, 15);
      for (const k of [-1, 1]) {
        const u = k * 0.94;
        m.face(
          "rubber",
          [s, 0, k],
          pt(u, -0.34, 5),
          pt(u, -0.18, 15),
          pt(u, 0.8, 8),
          pt(u, 0.8, 5),
        );
      }
    },
  );
  if (!lock) return;
  const center = (mm: number) => side(car, s, z - 0.046, 0.71, mm / 1000);
  car.add(
    id + ".lock",
    "Emblem",
    center(6),
    ["chrome", "rubber"],
    (m) => {
      const count = curveSamples(m, [8, 10, 14, 20], [6, 8, 8, 10], 6);
      m.rod("rubber", center(0), center(7), 0.016, count);
      m.rod("chrome", center(6.8), center(10), 0.013, count);
      if (!m.level) m.box("rubber", center(10), [0.002, 0.012, 0.002]);
    },
    1,
  );
}

/** @param car - Layout.
 * @param p - Shoulder roll and handle options.
 * @param s - Sign.
 * @param id - Fixed quarter, front wing or individual door.
 * @param a - Beginning of roll.
 * @param b - End of roll.
 * @returns Nothing. Each shut line cuts the narrow press line; a
 * continuous bright stripe would float across an open doorway. */
function ridge(car: Car, p: TenParameters, s: number, id: string, a: number, b: number) {
  const { d } = car;
  if (p.shoulderCrease === 0 || b - a < 0.015) return;
  const pt = (t: number, v: number): V => {
    const z = a + (b - a) * t;
    // Front wing seam rises towards the A post. Do not blindly follow the
    // rapid plunge at the nose or let the stamping disappear in the arch.
    const height =
      d.shoulder(z) -
      Math.min(0.145, Math.max(0.014, 0.136 - 0.124 * Math.max(0, z - d.frontBase)));
    const key = (height - d.floor + v * 0.009) / (d.shoulder(z) - d.floor);
    return side(car, s, z, key, 0.0015 + (1 - Math.abs(v)) * p.shoulderCrease * 0.008);
  };
  car.add(
    id + ".swage",
    "SideMoulding",
    pt(0.5, 0),
    ["body"],
    (m: Pen) => {
      const steps = m.level === 0 ? 15 : 6;
      for (let i = 0; i < steps; i++)
        for (const v of [-1, 1]) {
          const l = i / steps,
            r = (i + 1) / steps;
          m.face("body", [s, v, 0], pt(l, 0), pt(r, 0), pt(r, v), pt(l, v));
        }
    },
    1,
  );
}

/** @param car - Hardpoints. @param p - User options. @param s - Flank sign.
 * @param prefix - Canonical part prefix. @returns Nothing. */
export function pressings(car: Car, p: TenParameters, s: number, prefix: string) {
  const bays = doorBays(car),
    { d } = car;
  const first = bays[0],
    last = bays[bays.length - 1];
  if (!first || !last) return;
  sill(car, p, s, prefix);
  for (const bay of bays) {
    const id = prefix + (bay.front ? "FrontDoor" : "RearDoor");
    if (p.handles === "flush") pull(car, id, s, bay.from + 0.137, bay.front);
    ridge(car, p, s, id, bay.from + 0.005, bay.to - 0.005);
  }
  ridge(car, p, s, prefix + "Quarter", d.tail + 0.213, first.from - 0.005);
  ridge(car, p, s, prefix + "Fender", last.to + 0.005, d.nose - 0.251);
  if (p.waistStrip !== "none") {
    const from = last.to + 0.004,
      to = d.front - d.r - d.gap - 0.011;
    if (to - from < 0.03) return;
    const coat = p.waistStrip === "painted" ? "body" : "rubber";
    const edge = (q: number, v: number) =>
      side(car, s, from + (to - from) * q, 0.535 + v * (0.028 - 0.011 * q), 0.011);
    car.add(prefix + "Fender.moulding", "SideMoulding", edge(0.5, 0), [coat], (m) => {
      m.face(coat, [s, 0, 0], edge(0, -1), edge(1, -1), edge(1, 1), edge(0, 1));
    });
  }
}
