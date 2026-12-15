import type { Vec3 } from "@scenurgy/contracts";
import type { Paint } from "../../../shared/deck-vehicle/identity";
import { side, type Skin } from "../../../shared/deck-vehicle/skin";
import { bearings, mastPoint } from "./stance";
import type { VultureDroidControls as Params } from "./parameters";

type Kit = Skin<Params>;

/** A nested, raked neck. The lower sleeve length exceeds even one third
 * of the maximum rise (0.59 H / 3); overlap is mechanical, not a morph.
 * At zero travel the narrower sleeves are hidden in the fairing and head.
 * @param m - Unscaled local writer, +Y up and forward along +Z. */
export function neck(m: Kit) {
  const p = m.p;
  const stages = [
    ["mast", 0.139, "joint", 0.18],
    ["mast.middle", 0.111, "strut", 0.18],
    // This section extends inside the head. At maximum travel the
    // shortest overlap is 0.28 − 0.59/3 − (0.184 − 0.147) ≈ 0.046 H
    // before pitch. An equal length would leave a slit below the ovoid.
    ["mast.inner", 0.09, "dark", 0.28],
  ] as const;
  const n = m.lod === 2 ? 6 : m.lod === 1 ? 10 : 16;
  for (const [path, width, paint, top] of stages) {
    m.partId(path, "frame");
    const r = width * p.headWidth;
    const at = (i: number, t: number, s: number): Vec3 => {
      const a = (2 * Math.PI * i) / n;
      const [x, y, z] = mastPoint(p, t * p.height);
      return [x + Math.cos(a) * r * s, y, z + Math.sin(a) * r * s];
    };
    // Collars sit at the upper end of each section; the smaller sections
    // can pass through their centre. No coplanar caps inside the slide.
    for (let i = 0; i < n; i++) {
      const a = (2 * Math.PI * (i + 0.5)) / n;
      const out: Vec3 = [Math.cos(a), -0.38 * Math.sin(a), Math.sin(a)];
      m.face(paint, out, at(i, -0.067, 1), at(i + 1, -0.067, 1), at(i + 1, top, 1), at(i, top, 1));
      if (m.lod < 2) {
        m.partId(path + ".band", "collar");
        m.face(
          "gloss",
          out,
          at(i, 0.149, 1.08),
          at(i + 1, 0.149, 1.08),
          at(i + 1, 0.169, 1.08),
          at(i, 0.169, 1.08),
        );
        m.partId(path, "frame");
      }
    }
  }
}

/** @param m - Lobe's own drawing writer.
 * @param name - Semantic branch, including the upper/lower occurrence.
 * @param sign - Outward direction on this bank, ±X.
 * @param k - +1 upper, −1 lower. Telescoping bearing rings connect each
 * shell to its neighbour even at the maximum outward travel. */
export function sleeve(m: Kit, name: string, sign: number, k: number) {
  const p = m.p;
  const w = p.lobeWidth;
  const { y, z } = bearings(p);
  const x = (sign * (p.span - w)) / 2;
  const r = (k > 0 ? 0.082 : 0.106) * p.height;
  const f = side([x, y, z], sign);
  const n = m.lod === 2 ? 8 : m.lod === 1 ? 12 : 24;
  m.partId(name + ".sleeve", "root");
  // Outer portions stop inside the flight width. The sliding end begins
  // almost one lobe inboard and is concealed within the fixed socket.
  const drum = (paint: Paint, a: number, b: number, scale: number) => {
    m.ring(paint, f, [r * scale, r * scale, a * w], [r * scale, r * scale, b * w], n);
  };
  drum("strut", -0.97, 0.26, 1);
  drum("joint", 0.26, 0.33, 1.21);
  m.disc("gloss", f, r * 1.21, 0.33 * w, n);
  m.disc("joint", f, r * 0.85, 0.34 * w, n);
  // Two plated shoes cover the mechanical gap on either side of the
  // hinge. Vents occupy separate owner slots and share their vane's stroke.
  const gap = (p.cleft * p.height) / 2;
  m.partId(name + ".heel", "root");
  const front = 0.055 * p.length,
    back = z - 0.05 * p.length;
  m.box(
    [x, y + k * gap * 0.56, (front + back) / 2],
    [0.57 * w, 1.12 * gap, front - back],
    "joint",
    true,
  );
  const count = m.lod === 2 ? 0 : m.lod === 1 ? Math.min(3, p.ventCount) : p.ventCount;
  for (let i = 0; i < count; i++) {
    m.partId(name + ".vent" + String(i), "grille");
    m.box(
      [x, y + k * gap * ((i + 0.5) / count), front],
      [0.52 * w, (0.4 * gap) / count, 0.016 * p.length],
      "strut",
    );
  }
}

/** @param m - The writer still in the horizontal flight pose.
 * @param name - The owning half-wing. A forward optical recess and its
 * dark end-piece are not separate props when the wing swings down.
 * @param x - Axial centreline of this split shell.
 * @param k - Sign of the upper/lower lobe. */
export function tine(m: Kit, name: string, x: number, k: number) {
  const p = m.p;
  const { y, toe } = bearings(p);
  const gap = (p.height / 2) * p.cleft;
  const d = p.length / 2;
  // The dark, bevelled inner toe projects from a real inset below the
  // enamel tip. The lower face at z=d is the floor witness used by the
  // actuator. The top corner stays below the outer blade's lip.
  const stations = [
    [0.48, 0.19, 1.48, 0.12],
    [0.55, 0.225, 1.34, 0.33],
    [0.64, 0.211, 1.07, 0.32],
    [0.84, 0.143, 1, 0.41],
    [0.96, 0.087, 1, 0.37],
    [1, 0.064, 1, 0.15],
  ] as const;
  type Row = (typeof stations)[number];
  const point = (row: Row, side: number, lip: number): Vec3 => [
    x + side * row[1] * p.lobeWidth * (lip ? 0.73 : 1),
    y + k * (toe * row[2] + gap * p.taper * row[3] * lip),
    row[0] * d,
  ];
  m.partId(name + ".toe", "landing");
  for (let i = 1; i < stations.length; i++) {
    const a = stations[i - 1],
      b = stations[i];
    if (!a || !b) throw Error("Missing toe profile");
    for (const sign of [-1, 1]) {
      m.face(
        "strut",
        [sign, 0, 0],
        point(a, sign, 0),
        point(a, sign, 1),
        point(b, sign, 1),
        point(b, sign, 0),
      );
    }
    for (const edge of [0, 1]) {
      m.face(
        !edge && i > 2 ? "dark" : "joint",
        [0, edge ? k : -k, 0],
        point(a, -1, edge),
        point(a, 1, edge),
        point(b, 1, edge),
        point(b, -1, edge),
      );
    }
  }
  for (const [row, end] of [
    [stations[0], -1],
    [stations[5], 1],
  ] as const)
    m.face(
      "gloss",
      [0, 0, end],
      point(row, -1, 0),
      point(row, 1, 0),
      point(row, 1, 1),
      point(row, -1, 1),
    );
  // Socket tucked into the shell and bridging the two blades. This is a
  // solid attachment, not a pair of detached strokes on the foreground.
  const level = gap * (1 - (1 - p.taper) * 0.53);
  const base = toe * 1.49;
  const h = level - base + gap * 0.13;
  m.partId(name + ".socket", "collar");
  m.box([x, y + k * (base + h / 2), d * 0.53], [0.3 * p.lobeWidth, h, 0.112 * d], "strut", true);
  if (m.lod < 2)
    for (const sign of [-1, 1]) {
      const f = side([x + sign * 0.15 * p.lobeWidth, y + k * (base + h / 2), d * 0.53], sign);
      m.partId(name + (sign > 0 ? ".pinA" : ".pinB"), "disc");
      m.disc("joint", f, Math.min(h * 0.37, 0.052), 0.002, 8);
    }
}
