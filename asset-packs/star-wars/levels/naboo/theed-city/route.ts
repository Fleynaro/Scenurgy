import { variation } from "./controls";
import { Jig, Mason, tau, type Quad } from "./kit";
import { arcade, lamp, pillar } from "./arcade";
import { OCTANT, type Module } from "./plan";

/** Run a spindle rail along local X. Both terminal posts stay inside
 * the measured edge, leaving neighboring portals unobstructed. */
export function railing(k: Mason, f: Jig, id: string, length: number) {
  const a = length / 2,
    spans = Math.max(2, Math.round(length / k.c.balusters));
  k.box(f, id + ".kerb", "coping", "rib", -a, a, 0, 0.19, -0.18, 0.18, true);
  k.box(f, id + ".top", "rail", "rib", -a, a, 0.88, 1.05, -0.185, 0.185, true);
  for (let i = 0; i <= spans; i++) {
    const x = (length - 0.31) * (i / spans - 0.5),
      axis = f.move(x, 0, 0);
    if (i === 0 || i === spans)
      k.box(
        axis,
        id + ".post" + i,
        "pillar",
        "wall",
        -0.155,
        0.155,
        0.19,
        0.88,
        -0.154,
        0.154,
        true,
      );
    else if (k.c.lod !== 2 || i % 2 === 0) {
      const profile: readonly [number, number][] = k.c.lod
        ? [
            [0.19, 0.085],
            [0.88, 0.076],
          ]
        : [
            [0.19, 0.106],
            [0.25, 0.106],
            [0.34, 0.066],
            [0.46, 0.116],
            [0.72, 0.053],
            [0.81, 0.106],
            [0.88, 0.106],
          ];
      k.lathe(axis, id + ".turn" + i, "spindle", "column", profile, k.c.lod ? 6 : 8);
    }
  }
}
/** A concentric ray-and-ring mosaic. Chords are real tessellated insets
 * on the walking surface; their relief is under a centimetre. */
export function rosette(k: Mason, f: Jig, id: string, r: number) {
  const n = k.c.lod === 2 ? 16 : 32;
  for (let i = 0; i < n; i++) {
    const v = (j: number, a: number) =>
      f.p(r * a * Math.cos((tau * j) / n), 0.009, r * a * Math.sin((tau * j) / n));
    for (const [j, [a, b]] of (
      [
        [0.89, 1],
        [0.77, 0.84],
        [0.18, 0.26],
      ] as const
    ).entries()) {
      k.face(
        id + ".ring" + j,
        "rosette",
        j === 1 ? "gold" : "inlay",
        v(i, a),
        v(i + 1, a),
        v(i + 1, b),
        v(i, b),
      );
    }
    if (i % 2 === 0)
      k.face(
        id + ".ray" + i,
        "rosette",
        i % 4 ? "gold" : "inlay",
        v(i, 0.27),
        v(i + 2, 0.27),
        v(i + 1, i % 4 ? 0.55 : 0.76),
      );
  }
}
/** Three-sided basin plus a stepped weir. The upper surfaces form
 * independent water domains, while each stream is a connected ruled sheet.
 * There is no scene colour, normal bake, source UV or shadow term. */
export function cascade(k: Mason, f: Jig, id: string, w: number, L: number) {
  const c = k.c,
    b = w / 2,
    free = b - 0.21,
    spill = free * c.jet;
  const names: string[] = [];
  k.box(f, id + ".bed", "basin", "slate", -free, free, 0, 0.042, 0, L, true);
  for (const s of [-1, 1]) {
    const side = f.move((b - 0.105) * s, 0, 0);
    k.box(side, id + ".rim" + s, "coping", "wall", -0.105, 0.105, 0, 0.56, 0, L, true);
    k.box(side, id + ".lip" + s, "coping", "rib", -0.127, 0.127, 0.56, 0.65, 0, L);
  }
  k.box(f, id + ".end", "coping", "rib", -free, free, 0, 0.57, 0, 0.24, true);
  const foot = L * 0.59,
    step = (L - foot) / c.falls;
  function water(i: number, a: number, x: number, y: number, left: number, right: number) {
    const name = id + ".pool" + i;
    names.push(name);
    k.face(
      name,
      "water",
      "pool",
      f.p(left, y, a),
      f.p(left, y, x),
      f.p(right, y, x),
      f.p(right, y, a),
    );
  }
  water(0, 0.24, foot, 0.41, -free, free);
  const h = (c.head * 0.57) / c.falls;
  for (let i = 0; i < c.falls; i++) {
    const p = id + ".weir" + i,
      z = foot + i * step,
      y = 0.41 + h * (i + 1);
    k.box(f, p, "weir", "wall", -free, free, 0.042, y - 0.052, z, z + step, true);
    for (const s of [-1, 1])
      k.box(
        f.move((s * (free + spill)) / 2, 0, 0),
        p + ".lip" + s,
        "coping",
        "rib",
        -(free - spill) / 2,
        (free - spill) / 2,
        y - 0.052,
        y + 0.13,
        z,
        z + step,
      );
    water(i + 1, z, z + step, y, -spill, spill);
    // The falling sheet is not a sloping aqua block. Water follows a
    // ballistic arc off the dressed lip. Frequency is tied to span, and
    // local velocities gently split the lip into translucent strands.
    const n = c.lod === 2 ? 6 : Math.max(14, Math.round(k.count * spill)),
      bands = c.lod === 2 ? 3 : 6,
      g = 0.34 * Math.sqrt(h);
    const at = (j: number, t: number, foamy = false) => {
      const a = j / n - 0.5,
        x = spill * 2 * a;
      const curl = Math.sin(j * 3.24 + i) * 0.058 + 0.094 * Math.cos(j * 1.7);
      return f.p(
        x * (1 - 0.036 * t),
        y - h * t * t + (foamy ? 0.009 : 0),
        z - g * t * (1 + curl) - (foamy ? 0.012 : 0),
      );
    };
    for (let j = 0; j < n; j++) {
      const foam = variation(c.seed, 77 * i + j),
        whisker = foam > 0.65;
      for (let t = 0; t < bands; t++) {
        const a = at(j, t / bands),
          b = at(j + 1, t / bands),
          d = at(j + 1, (t + 1) / bands),
          e = at(j, (t + 1) / bands);
        k.face(p + ".sheet", "spill", "cascade", a, b, d, e);
        k.face(p + ".sheet", "spill", "cascade", e, d, b, a);
        if (c.lod !== 2 && whisker && t > 0) {
          const q = j + 0.075 + foam * 0.11;
          k.face(
            p + ".froth",
            "spill",
            "lace",
            at(j, t / bands, true),
            at(q, t / bands, true),
            at(q, (t + 1) / bands, true),
            at(j, (t + 1) / bands, true),
          );
        }
      }
      if (c.lod !== 2) {
        // Separate tongues of foam trail downstream, sparing the sides.
        // They are real level geometry, not an emission or baked caustic.
        const lip = (j: number, s: number) => {
          const [x, py, pz] = at(j, 1);
          return [x, py + 0.018 + foam * 0.024, pz - s] as const;
        };
        k.face(
          p + ".skirt",
          "spill",
          "lace",
          lip(j + 1, -0.031),
          lip(j + 1, 0.046 + foam * 0.19),
          lip(j + foam * 0.42, 0.064 + foam * 0.22),
          lip(j, 0.025),
        );
        if (foam > 0.52)
          k.face(
            p + ".skirt",
            "spill",
            "lace",
            lip(j + 0.8, 0.35),
            lip(j + 0.68, 0.36 + foam * 0.22),
            lip(j, 0.28),
          );
      }
    }
  }
  k.water.push({ surfaces: names, current: [-0.24 * f.si, -0.24 * f.co] });
}
/** Two independent transverse arcades support the deck, leaving a clear
 * framed waterway between banks. The walking path stays level. */
export function bridge(k: Mason, m: Module) {
  const c = k.c,
    L = m.length,
    f = m.entry,
    a = c.width / 2 + 0.57,
    h = -c.drop - 0.48;
  k.box(f, m.id + ".slab", "bridge", "paving", -a, a, -0.45, 0, 0, L, true);
  const w = a + 5.1;
  if (!k.plan.coast) {
    k.box(f, m.id + ".bottom", "basin", "slate", -w, w, h - 0.41, h - 0.16, 0, L, true);
    k.face(
      m.id + ".water",
      "water",
      "pool",
      f.p(-w, h, 0),
      f.p(-w, h, L),
      f.p(w, h, L),
      f.p(w, h, 0),
    );
    k.water.push({ surfaces: [m.id + ".water"], current: [0.42 * f.co, -0.42 * f.si] });
  }
  for (const s of [-1, 1]) {
    const id = m.id + ".side" + s,
      side = new Jig(f.p(s * (a - 0.24), 0, L / 2), f.yaw + Math.PI / 2);
    railing(k, side, id, L);
    for (const t of [-1, 1])
      k.box(
        side.move(t * (L / 2 - 0.21), 0, 0),
        id + ".foot" + t,
        "plinth",
        "wall",
        -0.21,
        0.21,
        h - 0.16,
        -0.45,
        -0.24,
        0.24,
        true,
      );
    arcade(k, side, id + ".vault", L / 2 - 0.41, h, 0.21, 0.21, -h - 0.65);
  }
}
/** The octagon is a fan of eight trapezoids, one for every possible
 * exit orientation. Entry, exit and branch share exactly the same datum. */
export function compass(k: Mason, m: Module) {
  const r = m.radius,
    f = m.entry.move(0, 0, r),
    a = r * Math.tan(OCTANT / 2);
  for (let j = 0; j < 8; j++) {
    const s = new Jig(f.at, f.yaw + j * OCTANT),
      edge = s.move(0, 0, r),
      id = m.id + ".side" + j;
    const p = s.p(-a, 0, r),
      q = s.p(a, 0, r),
      u = s.p(-a, -0.68, r),
      v = s.p(a, -0.68, r);
    k.face(m.id + ".floor", "deck", "paving", f.at, p, q, undefined, true);
    k.face(m.id + ".floor", "deck", "paving", f.p(0, -0.68, 0), v, u, undefined, true);
    k.face(m.id + ".floor", "deck", "paving", u, v, q, p, true);
    if (j === 4 || j === (8 + m.turn) % 8 || (m.spur && j === (m.turn < 0 ? 2 : 6))) continue;
    // Inset both ends at the octagon corners, away from adjacent exits.
    railing(k, edge.move(0, 0, -0.24), id, 2 * (a - 0.25));
    if (j % 2 === 1) lamp(k, edge.move(0, 1.05, -0.24), id + ".lamp");
  }
  rosette(k, f, m.id + ".sun", r * 0.62);
}
/** Treads overlap only below their walking plane. Solid cheek walls
 * follow a sloped profile between the two level landings; no jagged caps. */
export function flight(k: Mason, m: Module) {
  const a = k.c.width / 2 + 0.12,
    h = m.rise / m.steps,
    L = m.length,
    f = m.entry;
  k.box(f, m.id + ".lower", "platform", "paving", -a, a, -0.69, 0, 0, 1, true);
  for (let i = 0; i < m.steps; i++) {
    const z = 1 + i * k.c.tread,
      y = (i + 1) * h;
    k.box(f, m.id + ".riser" + i, "riser", "rib", -a, a, -0.69, y, z, z + k.c.tread, true);
    if (!k.c.lod)
      k.box(f, m.id + ".nose" + i, "border", "inlay", -a, a, y - 0.041, y, z - 0.026, z);
  }
  k.box(f, m.id + ".upper", "platform", "paving", -a, a, -0.69, m.rise, L - 1, L, true);
  for (const s of [-1, 1]) {
    const shift = f.move((a + 0.23) * s, 0, 0);
    const q = (z: number, b: number, t: number): Quad => [
      shift.p(-0.23, b, z),
      shift.p(0.23, b, z),
      shift.p(0.23, t, z),
      shift.p(-0.23, t, z),
    ];
    k.prism(
      m.id + ".cheek" + s,
      "stringer",
      "wall",
      q(0, -0.69, 0.83),
      q(L, -0.69, m.rise + 0.83),
      true,
    );
    k.prism(m.id + ".cap" + s, "rail", "rib", q(0, 0.83, 1), q(L, m.rise + 0.83, m.rise + 1), true);
    lamp(k, shift.move(0, m.rise + 1, L - 0.36), m.id + ".light" + s);
  }
}
/** Short open belvedere. Its far mouth remains a native continuation
 * point; a stylobate supports the long open sides at the rail ends. */
export function overlook(k: Mason, m: Module) {
  const a = k.c.width / 2 + 0.82,
    f = m.entry;
  k.box(f, m.id + ".base", "platform", "paving", -a, a, -0.72, 0, 0, m.length, true);
  for (const s of [-1, 1]) {
    const ax = f.move(s * (a - 0.32), 0, 0);
    railing(
      k,
      new Jig(ax.p(0, 0, m.length / 2), ax.yaw + Math.PI / 2),
      m.id + ".side" + s,
      m.length,
    );
    pillar(k, ax.move(0, 1.05, m.length - 0.48), m.id + ".post" + s, k.c.head - 0.3, 0.21);
  }
  arcade(k, f.move(0, 0, m.length - 0.48), m.id + ".head", a - 0.73, k.c.head + 0.75, 0.24);
  rosette(k, f.move(0, 0, m.length / 2), m.id + ".inlay", a * 0.65);
}
