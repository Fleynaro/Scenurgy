import { corner, type Loft } from "./loft";
import type { Finish } from "./stock";

/** Fractions in the same local frame as the parent loft:
 * height, inside radius, outside radius, lateral shift. */
type Rib = readonly [h: number, inside: number, outside: number, x?: number];
/** Closed radial shoes, vanes or rings. A structural member can start
 * on the drum and open out to the roof independently of plan radii,
 * the radius of the site, or any kind of authored landmark.
 * @param f - Local assembly. @param id - Stable member name.
 * @param material - Intrinsic stock. @param at - Centre bearing in radians.
 * @param arc - Subtended angle. @param low - Lower bearing.
 * @param high - Upper bearing. @param n - Number of angular bays. */
function sweep(
  f: Loft,
  id: string,
  material: Finish,
  at: number,
  arc: number,
  low: Rib,
  high: Rib,
  n = 1,
) {
  const draw = f.out.draw(f.site.id + ".detail." + id, material);
  const ring = (a: number, [h, ri, ro, x = 0]: Rib) => {
    const [u, w] = corner(a, f.p.radius);
    // A laterally displaced roof still owns only its original plot.
    // Clamp the pair as one section, preserving the inner/outer ordering.
    const scale = Math.min(1, (1 - Math.abs(x)) / ro);
    return [
      f.point(x + ri * u * scale, h, ri * w * scale),
      f.point(x + ro * u * scale, h, ro * w * scale),
    ] as const;
  };
  const full = arc >= Math.PI * 2 - 0.0001;
  const start = at - arc * 0.5;
  const h0 = (low[0] * f.p.height) / 146,
    h1 = (high[0] * f.p.height) / 146;
  for (let j = 0; j < n; j++) {
    const a = start + (arc * j) / n,
      b = start + (arc * (j + 1)) / n;
    const [i, o] = ring(a, low),
      [i2, o2] = ring(b, low);
    const [u, v] = ring(a, high),
      [u2, v2] = ring(b, high);
    const tx = (f.p.width * 0.5 * low[2]) / 81;
    // Wall U follows arc length, V follows height. The two returns use
    // the transverse plate chart rather than a stretched facade sample.
    draw.face(o, v, v2, o2, [a * tx, h0, a * tx, h1, b * tx, h1, b * tx, h0]);
    draw.face(i, i2, u2, u, [a * tx, h0, b * tx, h0, b * tx, h1, a * tx, h1]);
    draw.face(v, u, u2, v2);
    draw.face(o, o2, i2, i);
    if (!full && j === 0) draw.face(o, i, u, v);
    if (!full && j === n - 1) draw.face(o2, v2, u2, i2);
  }
}

/** @param f - Assembly and section.
 * @param foot - Top of bearing podium. @param seat - Bottom of the projected deck.
 * @param eave - Top of soffit. @param neck - Shaft fraction under the overhang.
 * @param cap - Outer edge fraction. @param dx - Ring-centre translation.
 * @param shift - Shaft-centre translation. */
export function undercroft(
  f: Loft,
  foot: number,
  seat: number,
  eave: number,
  neck: number,
  cap: number,
  dx: number,
  shift: number,
) {
  const { p, lod } = f;
  if (lod === 2) return;
  const tau = 2 * Math.PI;
  const weight = lod === 0 ? 1 : 2;
  const barrel = p.waist / 100;
  const wide = p.baseTop / 100;
  const delta = seat - foot;
  const span = eave - seat;
  // At a small change of radius the same returns act as brackets on
  // a vertical drum. With a big overhang they become deep undercroft ribs.
  for (let i = 0; i < p.pilasters; i += weight) {
    const a = ((i + 0.5) * tau) / p.pilasters,
      key = "bay." + String(i);
    const w = Math.min(0.115, (tau * 0.32) / p.pilasters);
    const b = Math.min(0.994, Math.max(wide, p.apron / 100) + 0.026);
    sweep(
      f,
      key + ".pier",
      "steel",
      a,
      w,
      [0, b * 0.89, b],
      [foot * 1.12, wide * 0.91, Math.min(0.998, wide + 0.054)],
    );
    if (lod === 0)
      sweep(
        f,
        key + ".toe",
        "strut",
        a,
        w * 1.35,
        [foot * 0.86, wide * 0.922, Math.min(0.999, wide + 0.045)],
        [foot * 1.14, wide * 0.92, Math.min(0.998, wide + 0.039)],
      );
    const sill = neck + (cap - neck) * 0.24;
    sweep(
      f,
      key + ".coffer",
      "steel",
      a,
      w,
      [seat - delta * 0.13, neck * 0.94, Math.min(neck * 1.09, 0.979), shift],
      [seat + span * 0.58, sill * 0.881, sill + (cap - sill) * 0.23, dx],
    );
  }
  for (let i = 0; i < p.rails; i += weight) {
    const t = (i + 0.5) / p.rails;
    const r = barrel + (neck - barrel) * t;
    const y = foot + t * delta;
    const b = Math.min(0.99, r + 0.023);
    sweep(
      f,
      "rail." + String(i),
      i === 0 ? "slate" : "steel",
      0,
      tau,
      [y - 0.013 * delta, r * 0.95, b, t * shift],
      [y + 0.017 * delta, r * 0.95, b - 0.001, t * shift],
      f.sides,
    );
  }
  if (p.knuckle > 0) {
    const bend = p.knuckle / 100;
    for (let i = 0; i < p.posts; i++) {
      // Half a bay to either side of the principal entrance. The front
      // bearing looks down −Z, and is never obscured by a brace on axis.
      const a = -Math.PI / 2 + ((i + 0.5) * tau) / p.posts,
        key = "brace." + String(i);
      const width = Math.min(0.109, (tau / p.posts) * 0.42);
      const reach = neck + (cap - neck) * bend;
      const footR = Math.min(0.995, wide + 0.052);
      const knee = Math.min(0.995, (barrel + neck) * 0.53);
      sweep(
        f,
        key + ".riser",
        "armour",
        a,
        width,
        [0, footR * 0.92, footR],
        [seat - delta * 0.18, knee * 0.91, knee, shift * 0.72],
      );
      sweep(
        f,
        key + ".elbow",
        "steel",
        a,
        width,
        [seat - delta * 0.18, knee * 0.91, knee, shift * 0.72],
        [seat + span * 0.39, knee * 0.92, reach * 0.995, dx],
      );
      sweep(
        f,
        key + ".cantilever",
        "armour",
        a,
        width,
        [seat + span * 0.39, knee * 0.92, reach * 0.995, dx],
        [eave + 0.004 * span, reach * 0.84, reach, dx],
      );
      const pin = cap * 0.97;
      sweep(
        f,
        key + ".shoe",
        "steel",
        a,
        width * 0.51,
        [seat + 0.34 * span, pin * 0.942, pin * 1.022, dx],
        [eave + span * 0.5, pin * 0.96, pin * 1.018, dx],
      );
      if (lod === 0)
        for (const side of [-1, 1]) {
          sweep(
            f,
            key + (side < 0 ? ".left" : ".right"),
            "strut",
            a + side * 0.179 * width,
            0.0055,
            [eave, cap * 0.953, cap * 0.982, dx],
            [
              eave + (1 - p.mast / 100 - eave) * (0.23 + 0.0076 * p.postHeight),
              cap * 0.963,
              cap * 0.971,
              dx,
            ],
          );
        }
    }
  }
  if (p.apronBay > 0) {
    // Mirrored service decks. The cowl is a real projecting curved panel;
    // a second recessed, glazed strip remains exposed along its upper edge.
    for (const side of [-1, 1]) {
      const a = (side * Math.PI) / 2,
        key = side < 0 ? "south" : "north";
      const w = (Math.min(1.5, tau / Math.max(1, p.posts)) * p.apronBay) / 100;
      const n = lod === 0 ? 12 : 6;
      const u = 1 - p.mast / 100 - eave;
      sweep(
        f,
        key + ".reveal",
        "seam",
        a,
        w,
        [eave - 0.22 * span, 0.72 * cap, 0.994 * cap, dx],
        [eave + u * 0.39, 0.74 * cap, 0.965 * cap, dx],
        n,
      );
      sweep(
        f,
        key + ".cladding",
        "armour",
        a,
        w * 0.971,
        [eave - 0.23 * span, 0.79 * cap, cap, dx],
        [eave + 0.301 * u, 0.76 * cap, 0.979 * cap, dx],
        n,
      );
      if (lod === 0)
        sweep(
          f,
          key + ".observation",
          f.panes,
          a,
          w * 0.947,
          [eave + 0.319 * u, 0.79 * cap, 0.972 * cap, dx],
          [eave + 0.369 * u, 0.74 * cap, 0.966 * cap, dx],
          n,
        );
    }
  }
  if (p.stairs > 0) {
    // Radial treads at the front and rear doors. Keep the outermost
    // landing within the caller's working envelope even on very wide plinths.
    const count = lod === 0 ? p.stairs : Math.ceil(p.stairs / 3);
    for (const side of [-1, 1]) {
      const label = side < 0 ? "south" : "north";
      const entrance = Math.min(wide * 0.975, 0.935);
      const door = Math.min(0.988, Math.max(wide, barrel) + 0.023);
      sweep(
        f,
        label + ".portal",
        "seam",
        (side * Math.PI) / 2,
        0.27,
        [0, entrance * 0.8, door],
        [foot * 1.1, entrance * 0.82, door],
        4,
      );
      sweep(
        f,
        label + ".lintel",
        "steel",
        (side * Math.PI) / 2,
        0.32,
        [foot * 0.97, entrance * 0.79, Math.min(0.997, door * 1.05)],
        [foot * 1.15, entrance * 0.78, door],
        5,
      );
      for (let i = 0; i < count; i++) {
        const t = i / count,
          ri = 0.997 - (0.997 - entrance) * t;
        const h = (foot * 0.34 * (i + 1)) / count;
        sweep(
          f,
          label + ".tread." + String(i),
          "pale",
          (side * Math.PI) / 2,
          0.186,
          [0, ri - (0.997 - entrance) / count - 0.001, ri],
          [h, ri - (0.997 - entrance) / count - 0.001, ri],
          4,
        );
      }
    }
  }
}

/** Hardware sits between the concentric roof sections, not on a flat
 * saucer silhouette. The longitudinal bars lean with each parent shell.
 * @param f - Local assembly. @param j - Course number.
 * @param bottom - Lower ring height. @param top - Upper ring height.
 * @param r0 - Base radius. @param r1 - Higher radius.
 * @param dx - Local shift. */
export function fasteners(
  f: Loft,
  j: number,
  bottom: number,
  top: number,
  r0: number,
  r1: number,
  dx: number,
) {
  const { p, lod } = f;
  if (!p.clips || lod === 2) return;
  const n = p.clips,
    pitch = (2 * Math.PI) / n;
  for (let i = 0; i < n; i += lod === 0 ? 1 : 2) {
    const a = (i + 0.5) * pitch,
      key = "clamp." + String(j) + "." + String(i);
    const width = Math.min(0.048, pitch * 0.097);
    const edge = r0 + (1 - Math.abs(dx) - r0) * 0.025;
    const end = Math.min(1 - Math.abs(dx), r1 + 0.012);
    sweep(f, key, "armour", a, width, [bottom, r0 * 0.956, edge, dx], [top, r1 * 0.95, end, dx]);
    if (lod === 0 && j === 1) {
      const y = top - 0.18 * (top - bottom);
      sweep(
        f,
        key + ".housing",
        "slate",
        a,
        pitch * 0.41,
        [y, r1 * 0.96, end * 1.005, dx],
        [top, r1 * 0.95, end, dx],
      );
      if (i % 2 === 0)
        sweep(
          f,
          key + ".light",
          "amber",
          a,
          pitch * 0.19,
          [y, r1 * 0.96, end * 1.013, dx],
          [y + (top - y) * 0.51, r1 * 0.95, end * 1.007, dx],
        );
    }
  }
}
