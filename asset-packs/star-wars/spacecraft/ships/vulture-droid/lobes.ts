import type { Vec3 } from "@scenurgy/contracts";
import { curve, side, fore, type Skin, type Frame, shift } from "../../../shared/deck-vehicle/skin";
import { stand } from "../../../shared/deck-vehicle/stand";
import type { Paint } from "../../../shared/deck-vehicle/identity";
import type { VultureDroidControls as Params } from "./parameters";
type Kit = Skin<Params>;

/** @param m - Checked model writer. @param sign - Port (−1) or starboard.
 * @param k - Upper (+1) or lower (−1) shell. Each shell is a real half
 * superellipse, not one thick capsule: the dark through-gap at either end
 * is part of the silhouette. Narrow panel boundaries are longitudinal
 * stations so a worn paint break cannot float off its curved surface. */
function vane(m: Kit, sign: number, k: number) {
  const p = m.p,
    d = p.length / 2,
    h = p.height / 2,
    w = p.lobeWidth / 2,
    x = sign * (p.span / 2 - w),
    y = p.standHeight + h,
    gap = p.cleft * h;
  const name = (sign < 0 ? "port" : "starboard") + (k < 0 ? ".lower" : ".upper");
  const sides = m.lod === 0 ? 14 : m.lod === 1 ? 8 : 4;
  const grid = m.lod === 0 ? 16 : m.lod === 1 ? 10 : 6;
  const cuts = new Set<number>([-1, 0, 1]);
  for (let i = 1; i < grid; i++) cuts.add((2 * i) / grid - 1);
  // Close break lines are merged at coarser levels to avoid needle strips.
  for (const t of [-p.aftStripe, p.stripe])
    for (const b of [-0.047, 0, 0.047]) {
      if (m.lod === 2 && b === 0) continue;
      const v = t + b;
      for (const u of cuts) if (Math.abs(v - u) < 0.021) cuts.delete(u);
      cuts.add(v);
    }
  if (m.lod === 0)
    for (const f of [-0.97, -0.93, -0.906, 0.907, 0.942, 0.975]) {
      if (Array.from(cuts).every((a) => Math.abs(a - f) > 0.014)) cuts.add(f);
    }
  const z = Array.from(cuts).sort((u, v) => u - v);
  const radius = (t: number) => 0.115 + 0.885 * Math.pow(Math.max(0, 1 - t * t), p.fullness * 0.82);
  const level = (t: number) => y + k * gap * (1 - (1 - p.taper) * Math.abs(t));
  const cap = h - gap - 0.027;
  const at = (t: number, i: number): Vec3 => {
    const a = (Math.PI * i) / sides;
    return [
      x + w * curve(Math.cos(a), p.crown) * radius(t),
      level(t) + k * cap * curve(Math.sin(a), p.crown) * Math.pow(radius(t), 1.3),
      d * t,
    ];
  };
  const normal = ([u, v, z]: Vec3): Vec3 => {
    const t = z / d,
      r = radius(t),
      a = w * r,
      b = cap * r ** 1.3;
    // Local superellipse gradient with a tapered axial component. The
    // shaded line at the seam still inherits the two physical curvatures.
    return [
      curve((u - x) / a, 2 / p.crown - 1),
      (curve((v - level(t)) / b, 2 / p.crown - 1) * w) / cap,
      (t * 0.225) / (0.22 + r),
    ];
  };
  m.partId(name, "vane");
  // End caps remain separate semantic surfaces; their dark paint carries
  // the weathered termination around the underside of the wing.
  for (const j of [-1, 1]) {
    const mid: Vec3 = [x, level(j), j * d];
    for (let i = 0; i < sides; i++) m.face("inset", [0, 0, j], mid, at(j, i), at(j, i + 1));
  }
  for (let i = 0; i < z.length - 1; i++) {
    const a = z[i],
      b = z[i + 1];
    if (a === undefined || b === undefined) throw new RangeError("Missing wing station");
    const t = (a + b) * 0.5,
      tip = Math.abs(t) > 0.882;
    const band = Math.abs(t - (t < 0 ? -p.aftStripe : p.stripe)) < 0.046;
    const plate = t < -0.19 ? "shell" : t > 0.24 ? "detail" : "faded";
    m.partId(name + ".well", "well");
    m.face(
      tip ? "inset" : band ? "strut" : "dark",
      [0, -k, 0],
      at(a, 0),
      at(b, 0),
      at(b, sides),
      at(a, sides),
    );
    for (let j = 0; j < sides; j++) {
      const chord = (j + 0.5) / sides;
      const edge = chord < p.lip || chord > 1 - p.lip,
        stripe = chord > 0.44 && chord < 0.61;
      const dark = tip || edge || stripe;
      const paint: Paint = band ? (edge ? "joint" : "trim") : dark ? "inset" : plate;
      const part = band ? (t > 0 ? ".fore" : ".aft") : edge ? ".lip" : tip ? ".cap" : "";
      m.partId(name + part, band ? "rib" : edge ? "edge" : tip ? "case" : "vane");
      m.face(
        paint,
        [Math.cos(chord * Math.PI), k * Math.sin(chord * Math.PI), 0],
        at(a, j),
        at(a, j + 1),
        at(b, j + 1),
        at(b, j),
        normal,
      );
    }
  }
  // The optical trim belongs in the recessed seam, ahead of the wing
  // bridge. Its rim overlaps the underside, never the opposite lobe.
  // Do not turn the forehead sensor or painted end caps into emitters.
  if (m.lod < 2) {
    const t = 0.3,
      r = Math.min(0.038, gap * 0.17),
      n = m.lod === 0 ? 8 : 6;
    const lens = fore([x, level(t) - k * r * 0.78, t * d]);
    m.partId(name + ".well.inlay", "collar");
    m.ring("strut", lens, [r * 1.6, r, -r], [r * 1.35, r * 0.84, 0], n);
    m.ring("dark", lens, [r * 1.35, r * 0.84, 0], [0, 0, 0], n);
    m.partId(name, "vane");
  }
  // Preserve the negative space between the lobes in the physical outline
  // too. Four fixed samples per half capture taper independently of LOD.
  for (let j = 0; j < 8; j++) {
    const t = (j - 3.5) / 4,
      extent = cap * radius(t) ** 1.3;
    m.box(
      [x, level(t) + (k * extent) / 2, t * d],
      [w * 1.69 * radius(t), extent, d / 4],
      null,
      true,
    );
  }
}

/** @param m - Current nominal vehicle. @param frame - Hub's outward side.
 * @param name - Occurrence address. Only this short join fills the cleft. */
function flange(m: Kit, frame: Frame, name: string) {
  const r = m.p.height * 0.132;
  m.partId(name + ".flange", "disc");
  m.ring("joint", frame, [r * 1.1, r, 0], [r * 0.96, r * 0.86, 0.015]);
  m.ring("strut", frame, [r * 0.96, r * 0.86, 0.015], [r * 0.77, r * 0.68, 0.019]);
  m.ring("dark", frame, [r * 0.77, r * 0.68, 0.019], [0, 0, 0.019]);
  if (m.lod < 2) {
    m.disc("detail", frame, r * 0.43, 0.025);
    m.disc("joint", frame, r * 0.247, 0.031);
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      m.disc(
        "gloss",
        shift(frame, r * 0.85 * Math.cos(a), r * 0.77 * Math.sin(a)),
        r * 0.036,
        0.025,
        6,
      );
    }
  }
}
/** @param m - Occurrence. Each connector touches both lobes and the
 * cross-body fairing. Support dimensions and spacing follow the actual
 * lobe roots rather than the camera or a nominal triangular footprint. */
export function lobes(m: Kit) {
  const { p } = m;
  for (const sign of [-1, 1]) {
    const name = sign < 0 ? "port" : "starboard";
    const x = (sign * (p.span - p.lobeWidth)) / 2,
      y = p.height / 2 + p.standHeight;
    m.partId(name, "pod");
    m.box(
      [x, y, 0],
      [p.lobeWidth * 0.694, p.height * p.cleft + 0.185, p.length * 0.143],
      "inset",
      true,
    );
    for (const k of [-1, 1]) vane(m, sign, k);
    m.partId(name + ".bridge", "root");
    m.box(
      [x - sign * p.lobeWidth * 0.227, y, 0.046],
      [p.lobeWidth * 0.59, p.height * 0.209, p.length * 0.207],
      "trim",
      true,
    );
    flange(m, side([x + sign * p.lobeWidth * 0.35, y, 0], sign), name);
    const count = m.lod === 2 ? 0 : m.lod === 1 ? Math.min(4, p.ventCount) : p.ventCount;
    if (count > 0) {
      m.partId(name + ".vent", "grille");
      for (const j of [-1, 1])
        for (let i = 0; i < count; i++)
          m.box(
            [x, y + p.cleft * p.height * 0.84 * ((i + 0.5) / count - 0.5), j * p.length * 0.083],
            [p.lobeWidth * 0.527, (p.cleft * p.height * 0.32) / count, p.length * 0.033],
            "strut",
          );
    }
    // A nine-centimetre shoe overlaps even the tapered, sampled
    // physical root at the tallest and narrowest design settings.
    stand(m, name + ".pad", x, 0, 0.312, 0.73, 0.09);
  }
}
