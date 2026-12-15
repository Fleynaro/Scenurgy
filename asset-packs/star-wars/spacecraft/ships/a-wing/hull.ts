import { ordinate, section, stations } from "./profile";
import type { Vec3 } from "@scenurgy/contracts";
import { add, mid, mul, sub, up } from "../../shared/sheet-metal";
import { box, loft, name, pitch, rod, sides, type Frame, type Put, type Yard } from "./drawing";
import type { ArrowControls as P } from "./parameters";

/** @param p - Admitted parameters at nominal 6.9 m. @param f - Raised or
 * settled local frame. @param put - Deferred part writer. @param detail - Curve resolution.
 * Stations intersect the white and red reference triangles.
 * The broad red fork, white swept halves and short dorsal
 * blister are read in combination; no scaled-down delta-wing mesh is used. */
export function hull(p: P, f: Frame, put: Put, detail: number) {
  const { at } = f;
  const shoulder = -0.7,
    tip = 3.45,
    junction = 0.74,
    split = tip - p.notch;
  // Share the projected edges between red and ivory surfaces. The outer
  // sliver at the nose is never zero-width, even with the narrowest nose.
  const fraction = (z: number) => (z - shoulder) / (tip - shoulder);
  const half = (z: number) =>
    section(z, 1) + 0.5 * ((p.beam - 3.907) * (1 - fraction(z)) + (p.nose - 1.38) * fraction(z));
  const stripe = (z: number) => (p.stripes + (p.nose - 0.046 - p.stripes) * fraction(z)) / 2;
  const thickness = (z: number) => Math.max(0.035, section(z, 4));
  // The keel is a shallow, closed saddle below (not through) the cockpit.
  // Its front ends level with the blade of the prow.
  put("keel", "keel", undefined, at(0, -0.385, -0.51), "panel", (m) => {
    const loop = (z: number, y: number) => [
      at(-0.634, y, z),
      at(-0.434, y - 0.11, z),
      at(0.434, y - 0.11, z),
      at(0.634, y, z),
    ];
    loft(m, loop(-2.39, -0.358), loop(0.812, -0.297));
  });
  // Cap only the two ends. Successive measured spans share their
  // perimeter, not a pair of internal bulkheads at every station.
  const spine = (m: Yard, a: number, b: number, ring: (z: number) => Vec3[]) => {
    const grid = stations(a, b, m.n(1, 2, 4)),
      start = ring(a),
      end = ring(b);
    const cap = (r: Vec3[], e: number) => {
      const [q, w, s, t] = r;
      if (!q || !w || !s || !t) throw Error("Missing A-wing spine corner");
      m.sheet([0, 0, e], q, w, s, t);
    };
    cap(start, -1);
    cap(end, 1);
    let previous = start;
    for (const z of grid.slice(1)) {
      const next = ring(z),
        centre = mul(previous.reduce(add), 0.25);
      for (const [j, v] of previous.entries()) {
        const k = (j + 1) % 4,
          w = previous[k],
          r = next[k],
          s = next[j];
        if (!w || !r || !s) throw Error("Missing A-wing spine edge");
        m.sheet(sub(mid(v, w), centre), v, w, r, s);
      }
      previous = next;
    }
  };
  // Terminate the main mass at the root of the slot. The air gap is a
  // genuine negative space from both sides, including at Far.
  put("nose", "prow", "keel", at(0, 0, (split + junction) / 2), "band", (m) => {
    const ring = (z: number) =>
      sides.flatMap((d) => [
        at(d * stripe(z), -d * thickness(z), z),
        at(d * stripe(z), d * thickness(z), z),
      ]);
    spine(m, junction, split, ring);
  });
  for (const d of sides) {
    const id = name(d),
      wing = id + ".wing",
      cheek = id + ".cheek";
    const q = (x: number, y: number, z: number) => at(d * x, y, z);
    const panel = (z: number, inside: number, height = thickness(z)) => [
      q(inside, -height, z),
      q(inside, height, z),
      q(stripe(z), height, z),
      q(stripe(z), -height, z),
    ];
    put(id + ".tip", "prow", "nose", q(0.33, 0, tip - 0.2), "band", (m) => {
      spine(m, split, tip, (z) => panel(z, p.gap / 2));
    });
    put(cheek, "cheek", "keel", q(0.532, 0, 0.012), "band", (m) => {
      loft(m, panel(shoulder, 0.473, 0.434), panel(junction, 0.473, 0.434));
    });
    // Taper the raised sill back down to the nose. The leading glass
    // radius drops to 50 mm above that seam; no open tunnel below it.
    put(id + ".apron", "fairing", "nose", q(0.26, 0.348, 1.029), "band", (m) => {
      const edge = (z: number, w: number) => [
        q(0, 0.26, z),
        q(0, 0.434, z),
        q(w, 0.434, z),
        q(w + 0.1, 0.26, z),
      ];
      loft(m, edge(junction, 0.46), edge(1.288, 0.07));
      // Wrap the two visible edges of the ramp and bury the final
      // lip inside the solid prow. A single flat quad left two open
      // triangles in the frame when viewed from the deck.
      loft(m, edge(1.288, 0.07), [
        q(0, 0.234, 1.462),
        q(0, 0.26, 1.462),
        q(0.133, 0.26, 1.462),
        q(0.159, 0.234, 1.462),
      ]);
    });
    // Shared shoulder stations sampled along the rounded leading edge.
    // t=0 is the centre paint break, t=pi/2 the outside chine. Thirteen
    // sampled rolls at each measured Z form a continuous skin. Compute
    // tangents against the same interpolant at every tessellation level.
    const skin = (z: number, t: number, e: number, extra = 0) => {
      const x = stripe(z) + ((half(z) - stripe(z)) * t * 2) / Math.PI;
      return q(x, e * (ordinate(z, (t * 2) / Math.PI) + extra), z);
    };
    const outer = (z: number, t: number, e: number): Vec3 => {
      const a = sub(skin(z, t + 0.001, e), skin(z, t - 0.001, e));
      const b = sub(skin(z + 0.001, t, e), skin(z - 0.001, t, e));
      const s = (-e * d) / 1e-6;
      return [
        (a[1] * b[2] - a[2] * b[1]) * s,
        (a[2] * b[0] - a[0] * b[2]) * s,
        (a[0] * b[1] - a[1] * b[0]) * s,
      ];
    };
    put(wing, "web", cheek, q(0.959, 0, 0.33), "shell", (m) => {
      const count = m.n(12, 6, 3),
        grid = stations(shoulder, tip, m.n(1, 2, 4));
      const edge = (z: number, e: number) => skin(z, Math.PI / 2, e);
      let start = shoulder;
      for (const end of grid.slice(1)) {
        for (const e of sides)
          for (let i = 0; i < count; i++) {
            const a = (Math.PI * 0.5 * i) / count,
              b = (Math.PI * 0.5 * (i + 1)) / count;
            const s = skin(start, a, e),
              t = skin(start, b, e),
              u = skin(end, b, e),
              v = skin(end, a, e);
            m.sheet(outer(start, a, e), s, t, u, v, (vertex) =>
              outer(vertex[2], vertex === s || vertex === v ? a : b, e),
            );
          }
        m.sheet([d, 0, 0.31], edge(start, 1), edge(start, -1), edge(end, -1), edge(end, 1));
        m.sheet(
          [-d, 0, 0],
          skin(start, 0, 1),
          skin(start, 0, -1),
          skin(end, 0, -1),
          skin(end, 0, 1),
        );
        start = end;
      }
      for (const [z, normal] of [
        [shoulder, -1],
        [tip, 1],
      ] as const) {
        for (const e of sides)
          for (let i = 0; i < count; i++) {
            const a = (Math.PI * 0.5 * i) / count,
              b = (Math.PI * 0.5 * (i + 1)) / count;
            m.sheet([0, 0, normal], q(stripe(z), 0, z), skin(z, a, e), skin(z, b, e));
          }
        m.sheet([0, 0, normal], q(stripe(z), 0, z), edge(z, -1), edge(z, 1));
      }
    });
    // Markings wrap the same curve as their substrate. Bias only a few
    // millimetres so grazing views do not alternate between two colours.
    for (let i = 1; i < p.bays; i++) {
      const z = shoulder + (4.15 * i) / p.bays;
      const key = wing + ".seam" + String(i);
      put(
        key,
        "line",
        wing,
        skin(z, 0.4, 1),
        "steel",
        (m) => {
          const n = m.n(12, 6, 3);
          for (let j = 0; j < n; j++) {
            const a = (Math.PI * 0.5 * j) / n,
              b = (Math.PI * 0.5 * (j + 1)) / n;
            m.sheet(
              up,
              skin(z, a, 1, 0.003),
              skin(z, b, 1, 0.003),
              skin(z + 0.007, b, 1, 0.003),
              skin(z + 0.007, a, 1, 0.003),
            );
          }
        },
        0,
      );
    }
    for (let i = 0; i < 3; i++) {
      const z = 0.018 + i * 0.258,
        key = id + ".inlet" + String(i);
      const corner = (offset: number, v: number) => skin(z + offset, v, 1, 0.005);
      put(
        key,
        "louvre",
        wing,
        corner(0, 0.41),
        "panel",
        (m) => {
          m.sheet(up, corner(0, 0.3), corner(0, 0.58), corner(0.032, 0.58), corner(0.032, 0.3));
        },
        1,
      );
    }
    for (let i = 0; i < 3; i++) {
      const z = 1.54 + i * 0.358,
        key = id + ".panel" + String(i);
      // Flush service panels and contrasting corner fasteners are drawn
      // directly in the inclined red plane, never as hovering flat boxes.
      const face = (w: number, s: number) => q(w, thickness(s) + 0.004, s);
      put(
        key,
        "line",
        "nose",
        face(0.36, z),
        "dark",
        (m) => {
          for (const t of [z, z + 0.251])
            m.sheet(
              up,
              face(0.104, t),
              face(0.546, t),
              face(0.546, t + 0.008),
              face(0.104, t + 0.008),
            );
          for (const x of [0.104, 0.54])
            m.sheet(
              up,
              face(x, z),
              face(x + 0.006, z),
              face(x + 0.006, z + 0.25),
              face(x, z + 0.25),
            );
        },
        0,
      );
      const lock = face(0.481, z + 0.191);
      rod(
        put,
        key + ".pin",
        "bolt",
        "nose",
        i === p.detailSeed % 3 ? "marker" : "steel",
        lock,
        add(lock, [0, 0.006, 0]),
        0.017,
        0,
      );
    }
    // A broad socket bridges each swept shoulder to a slender cosmetic
    // end rail; only its flat illuminated cap is surveyed by the game.
    const pin = (z: number, y = 0) => q(p.beam / 2 + 0.068, y, z);
    rod(
      put,
      id + ".mount",
      "rack",
      wing,
      "dark",
      q(p.beam / 2 - 0.39, 0, -0.503),
      pin(-0.503),
      0.171,
      2,
      0.095,
    );
    rod(
      put,
      id + ".railcase",
      "pin",
      id + ".mount",
      "panel",
      pin(-1.07),
      pin(0.36),
      0.087,
      2,
      0.068,
    );
    rod(put, id + ".extension", "pin", id + ".railcase", "shell", pin(0.34), pin(0.991), 0.032);
    rod(put, id + ".optic", "optic", id + ".extension", "band", pin(0.963), pin(1.132), 0.049);
    for (let i = 0; i < 4; i++) {
      const z = -0.946 + 0.36 * i;
      rod(
        put,
        id + ".clamp" + String(i),
        "rim",
        id + ".railcase",
        "dark",
        pin(z),
        pin(z + 0.054),
        0.095,
        1,
      );
    }
    rod(
      put,
      id + ".ridge",
      "pin",
      id + ".railcase",
      "steel",
      pin(-1.16, 0.088),
      pin(-0.096, 0.088),
      0.025,
      1,
    );
  }
  // The main aft beam connects the pods without spanning the pilot's
  // volume. Its blunt rear face supports four small secondary lights.
  put("tail", "fairing", "keel", at(0, 0, -1.466), "shell", (m) => {
    const ring = (z: number, w: number) => [
      at(-w, 0.38, z),
      at(w, 0.38, z),
      at(w, -0.399, z),
      at(-w, -0.399, z),
    ];
    loft(m, ring(-0.507, 1.28), ring(-2.511, 0.905));
  });
  put("blister", "spine", "tail", at(0, 0.633, -1.32), "band", (m) => {
    const count = m.n(2 * detail, 16, 8);
    // The silhouette tapers over the same 1.801 metres as the ridge. Its
    // front arch matches the actual bubble height even after a cabin edit.
    // Share the elliptical tangent along the curved strip, not across caps.
    const z0 = -0.511,
      z1 = -2.312,
      y = 0.371,
      height = p.rise + 0.07;
    const dr = (0.53 - 0.226) / (z0 - z1),
      dh = (height - 0.321) / (z0 - z1);
    const arch = (z: number, r: number, h: number) => (i: number) => {
      const a = Math.PI * (i / count - 0.5),
        s = Math.sin(a),
        c = Math.cos(a);
      return {
        p: at(r * s, y + h * c, z),
        normal: [s / r, c / h, (-dr * s * s) / r - (dh * c * c) / h] as Vec3,
      };
    };
    const nose = arch(z0, 0.53, height),
      tail = arch(z1, 0.226, 0.321);
    for (let i = 0; i < count; i++) {
      const a = nose(i),
        b = nose(i + 1),
        c = tail(i + 1),
        d = tail(i);
      m.sheet(
        a.normal,
        a.p,
        b.p,
        c.p,
        d.p,
        (point) => (point === a.p ? a : point === b.p ? b : point === c.p ? c : d).normal,
      );
      m.sheet([0, 0, 1], at(0, y, z0), a.p, b.p);
      m.sheet([0, 0, -1], at(0, y, z1), d.p, c.p);
    }
    m.sheet([0, -1, 0], nose(0).p, tail(0).p, tail(count).p, nose(count).p);
  });
  rod(
    put,
    "spine.ridge",
    "spine",
    "blister",
    "band",
    at(0, 0.994 + (p.rise - 0.56) * 0.929, -0.639),
    at(0, 0.712 + (p.rise - 0.56) * 0.082, -2.165),
    0.043,
    1,
    0.026,
  );
  for (const d of sides) {
    const id = name(d);
    for (let i = 0; i < 4; i++) {
      const z = -1.12 - 0.233 * i;
      box(
        put,
        id + ".service" + String(i),
        "cell",
        "tail",
        i === 0 ? "steel" : "panel",
        at(d * 0.645, 0.383, z),
        [0.124, 0.012, 0.041],
        1,
      );
    }
  }
}

/** @param p - Shoe length and stance drive the parked placement. @param f -
 * Use the same absolute leg rotation for the pad, sleeve and their bearings. */
export function undercarriage(p: P, f: Frame, put: Put) {
  for (const { id, top, toe, a } of f.legs) {
    const base = id + ".leg",
      centre = mid(top, toe);
    rod(put, base, "leg", "keel", "steel", top, toe, 0.076, 2, 0.057);
    rod(
      put,
      base + ".sleeve",
      "piston",
      base,
      "band",
      top,
      add(centre, mul(sub(toe, centre), 0.29)),
      0.102,
    );
    rod(
      put,
      base + ".trunnion",
      "hinge",
      "keel",
      "steel",
      add(top, [-0.138, 0, 0]),
      add(top, [0.138, 0, 0]),
      0.096,
      1,
    );
    // The compressible portion and torque links are descendants of the
    // strut, not decoration parented to the static keel. Construct them in
    // the same pose as the toe so an imported half-stroke also folds cleanly.
    const along = (t: number) => add(top, mul(sub(toe, top), t));
    rod(put, base + ".collar", "piston", base, "trim", along(0.603), along(0.669), 0.111, 1, 0.091);
    rod(put, base + ".seal", "piston", base, "dark", along(0.666), along(0.701), 0.086, 1);
    rod(put, base + ".boot", "piston", base, "panel", along(0.88), along(0.98), 0.075, 1, 0.088);
    const knuckle = add(along(0.79), pitch([0, 0, id === "fore" ? -0.19 : 0.19], a));
    for (const d of sides) {
      const offset: Vec3 = [0.049 * d, 0, 0];
      const joint = add(knuckle, offset),
        side = base + "." + name(d);
      rod(
        put,
        side + ".upper",
        "piston",
        base,
        "steel",
        add(along(0.623), offset),
        joint,
        0.017,
        0,
      );
      rod(put, side + ".lower", "piston", base, "steel", joint, add(along(0.93), offset), 0.017, 0);
      const offsetZ = d * p.foot * 0.29;
      box(
        put,
        side + ".tread",
        "pad",
        base,
        "steel",
        add(toe, pitch([0, 0.051, offsetZ], a)),
        [0.197, 0.022, p.foot * 0.18],
        0,
        a,
      );
    }
    rod(
      put,
      base + ".knuckle",
      "axle",
      base,
      "trim",
      add(knuckle, [-0.076, 0, 0]),
      add(knuckle, [0.076, 0, 0]),
      0.028,
      0,
    );
    box(put, base + ".shoe", "pad", base, "panel", toe, [0.22, 0.09, p.foot], 2, a);
    const pin = add(toe, pitch([0, 0.04, 0], a));
    rod(
      put,
      base + ".axle",
      "axle",
      base,
      "trim",
      add(pin, [-0.12, 0, 0]),
      add(pin, [0.12, 0, 0]),
      0.037,
      1,
    );
  }
}
