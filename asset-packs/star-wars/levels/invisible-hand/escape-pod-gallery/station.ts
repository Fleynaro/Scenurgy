import type { Vec2, Vec3 } from "@scenurgy/contracts";
import { Plane, along, up, type Stock } from "./stock";
import { allowance, thickness, threshold, sides, type EscapeStation } from "./plan";

/** @param wall - Bay plane with origin at the hinge circle's centre.
 * @param id - Physical ownership prefix shared by both faces.
 * @param inside - Reverse the outer plane's lighting, not its drawing axes.
 * @returns A watertight annulus between the service sleeve and a squared
 * bearing. A square tangent at the cardinal directions would create zero
 * area triangles; 40 mm of material is retained at the thinnest points. */
function perforate(wall: Plane, id: string, inside: boolean) {
  const { c, shoulder, center } = wall.w.p;
  const r = c.diameter / 2 + allowance,
    s = r + 0.04;
  const circle = (i: number): Vec2 => [Math.cos((i * Math.PI) / 24), Math.sin((i * Math.PI) / 24)];
  const radial = ([x, y]: Vec2, k: number): Vec2 => [x * k, y * k];
  const square = (v: Vec2) => radial(v, s / Math.max(Math.abs(v[0]), Math.abs(v[1])));
  // A fixed multiple of eight hits all four corners and keeps the
  // pod clearance identical when adjoining modules switch LOD.
  for (let i = 0; i < 48; i++) {
    const a = circle(i),
      b = circle(i + 1),
      A = radial(a, r),
      B = radial(b, r);
    wall.plate(id, "station", "wall", [A, B, square(b), square(a)], 0, undefined, inside);
    if (inside) {
      const out: Vec3 = [0, -a[1], -a[0]];
      wall.w.patch(
        id + ".liner",
        "reveal",
        "iron",
        out,
        wall.at(...A),
        wall.at(...B),
        wall.at(...B, -thickness),
        wall.at(...A, -thickness),
        true,
      );
    }
  }
  const side = c.pitch / 2 - s;
  for (const sign of sides)
    wall.rect(id, "station", "wall", sign * (s + side / 2), 0, side, 2 * s, 0, undefined, inside);
  const hi = shoulder - center - s,
    lo = center - c.lift - s;
  wall.rect(id, "station", "wall", 0, s + hi / 2, c.pitch, hi, 0, undefined, inside);
  wall.rect(id, "station", "wall", 0, -s - lo / 2, c.pitch, lo, 0, undefined, inside);
}

/** @param w - Shared material writer. @param seat - Signed station and
 * selected bore. The upper tread ends exactly against the hatch's flat
 * chord, not at the circle's lower tangent. A 0.64 m tread fits even the
 * smallest admitted 1.2 m opening at a height of 100 mm above tangent. */
function boarding(w: Stock, seat: EscapeStation) {
  const { half, sill, c } = w.p,
    { range, side } = seat,
    steps = 3,
    step = (sill - c.lift) / steps;
  const floor = new Plane(w, [side * half, c.lift, range], along, [-side, 0, 0], up);
  for (let i = 0; i < steps; i++) {
    const id = "escape." + seat.id + ".step." + String(i);
    const x = threshold + (steps - i - 0.5) * c.tread;
    const h = (i + 1) * step;
    // The underside of the next tread is supported by the preceding
    // riser. Return cheeks close the visible triangular envelope.
    floor.rect(id, "tread", "steel", 0, x, 0.64, c.tread, h, undefined, true);
    const lip = new Plane(w, floor.at(0, x + c.tread / 2), along, up, [-side, 0, 0]);
    lip.rect(id + ".face", "riser", "frame", 0, h - step / 2, 0.64, step, 0, undefined, true);
    for (const s of sides) {
      const cheek = new Plane(w, floor.at(s * 0.32, x), [-side, 0, 0], up, [0, 0, s]);
      cheek.rect(
        id + ".cheek" + String(s),
        "riser",
        "frame",
        0,
        h / 2,
        c.tread,
        h,
        0,
        undefined,
        true,
      );
    }
    if (w.lod < 2)
      floor.rect(id + ".stripe", "guide", "stripe", 0, x + c.tread * 0.34, 0.58, 0.024, h + 0.001);
    if (w.lod === 0)
      for (let j = 0; j < 3; j++)
        floor.rect(
          id + ".grip." + String(j),
          "grate",
          "iron",
          0,
          x + (j - 1.5) * c.tread * 0.18,
          0.55,
          0.013,
          h + 0.0015,
        );
  }
}

/** Two independent rows, one full-height vent, one control strip. Dark
 * slats and their pilots belong to separate surfaces for optical picks.
 * @param wall - Mounting plane, U longitudinal, V up, N inboard.
 * @param id - Owner of the surrounding perforated casing. */
function dress(wall: Plane, id: string) {
  const { w } = wall,
    { c } = w.p;
  const mid = (c.pitch / 2 - 0.15 + c.diameter / 2 + 0.34) / 2;
  const span = 2 * (mid - c.diameter / 2 - 0.34);
  for (const side of sides) {
    const p = id + (side < 0 ? ".intake" : ".service"),
      u = side * mid;
    wall.rect(p, "bezel", "frame", u, 0.13, span, 1.84, 0.053, 0);
    if (side === -1) {
      if (c.vents) {
        wall.rect(p + ".slot", "vent", "ink", u, 0.45, span * 0.84, 1.08, 0.06);
        if (w.lod !== 2)
          for (let i = 0; i < c.vents; i++) {
            const x = u + ((i + 0.5) / c.vents - 0.5) * span * 0.82;
            wall.rect(
              p + ".fin." + String(i),
              "louvre",
              "steel",
              x,
              0.45,
              (span * 0.34) / c.vents,
              1.04,
              0.079,
              w.lod === 0 ? 0.06 : undefined,
            );
          }
      }
      wall.rect(p + ".pad", "control", "ink", u, -0.33, span * 0.87, 0.31, 0.074, 0.053);
      if (w.lod < 2) {
        wall.rect(p + ".bar", "guideLight", "amber", u - 0.15 * span, -0.33, 0.025, 0.15, 0.079);
        wall.rect(p + ".dial", "control", "steel", u + 0.12 * span, -0.33, 0.045, 0.082, 0.079);
      }
    } else {
      wall.rect(p + ".panel", "control", "ink", u, 0.55, span * 0.75, 0.76, 0.076, 0.053);
      wall.rect(p + ".pilot", "guideLight", "green", u, 0.77, span * 0.42, 0.105, 0.081);
      if (w.lod === 0)
        for (let i = 0; i < 4; i++)
          wall.rect(
            p + ".lamp." + String(i),
            "guideLight",
            i === 2 ? "green" : "amber",
            u,
            0.28 + 0.092 * i,
            span * (i % 2 ? 0.42 : 0.24),
            0.036,
            0.081,
          );
      for (let i = 0; i < 2; i++)
        wall.rect(
          p + ".grille." + String(i),
          "vent",
          "ink",
          u,
          -0.12 - 0.39 * i,
          span * 0.7,
          0.31,
          0.07,
        );
    }
  }
}

/** @param wall - Signed wall plane. @param seat - Physical pod socket.
 * The exposed actuator support is independent of the hatch's moving
 * panels. It starts on the secondary crown coupling and ends partway up
 * the bevel, at a point that follows the actual roof pitch. */
function suspension(wall: Plane, seat: EscapeStation) {
  const { w } = wall,
    { side, range } = seat,
    { c, center, half, shoulder, crown } = w.p;
  const id = "escape." + seat.id + ".support",
    low = c.diameter / 2 + 0.525;
  const reach = (half - crown) * 0.5,
    high = (shoulder + c.height) / 2 - center;
  wall.rect(id, "brace", "steel", 0, low + 0.065, 0.79, 0.13, 0.16, 0.01);
  for (let i = 0; i < c.arms; i++) {
    const u = (i - (c.arms - 1) / 2) * 0.27;
    const q = id + ".arm." + String(i);
    const front = new Plane(w, [side * half, center, range + u], [-side, 0, 0], up, along);
    const rear = new Plane(w, front.origin, front.u, front.v, [0, 0, -1]);
    const contour: Vec2[] = [
      [0.035, low + 0.13],
      [0.15, low + 0.13],
      [reach + 0.064, high - 0.09],
      [reach - 0.072, high - 0.09],
    ];
    front.plate(q, "strut", "steel", contour, 0.058, -0.058);
    rear.plate(q, "strut", "frame", contour, 0.058);
    wall.rect(
      q + ".shoe",
      "brace",
      "frame",
      u,
      high - 0.06,
      0.17,
      0.15,
      reach + 0.083,
      reach - 0.098,
    );
    if (w.lod === 0) {
      wall.rect(q + ".band", "joint", "iron", u, low + 0.17, 0.15, 0.07, 0.214, 0.02);
      wall.rect(q + ".pin", "joint", "steel", u, low + 0.17, 0.063, 0.052, 0.223, 0.214);
    }
  }
}

/** @returns A complete structural bay, never an opaque dummy hatch. */
export function station(w: Stock, seat: EscapeStation) {
  const { side, range, at } = seat,
    { half, center } = w.p,
    id = "escape." + seat.id;
  w.partAt(id, "station", at);
  const wall = new Plane(w, [side * half, center, range], along, up, [-side, 0, 0]);
  perforate(wall, id, true);
  perforate(new Plane(w, wall.at(0, 0, -thickness), along, up, [side, 0, 0]), id, false);
  boarding(w, seat);
  dress(wall, id);
  suspension(wall, seat);
}
