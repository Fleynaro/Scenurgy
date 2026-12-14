import type { Vec3 } from "@scenurgy/contracts";
import { across, up, front, add, sub, mul, mid, tau } from "../../shared/sheet-metal";
import { astromechBay } from "../../shared/astromech-well";
import { block, pipe, sides, mix, type Frame, type Metal, type Put } from "./frame";
import type { Delta7Controls } from "./parameters";
import type { Finish } from "./identity";

/** Transverse profile, metres: station along Z, half beam, bottom,
 * upper shoulder, ridge height, ridge half width. The flat shoulder and
 * raised ridge give a thin silhouette without an opaque roof over
 * the pilot. Loft adjacent convex sections with matching landmarks. */
type Section = readonly [
  z: number,
  w: number,
  bottom: number,
  shoulder: number,
  rise: number,
  flat: number,
];
/** @param f - Datum at the wing plane. @param s - Ordered section.
 * @returns A cyclic octagon, starting on the starboard side of the crown. */
function section(f: Frame, [z, w, b, shoulder, y, flat]: Section) {
  const side = (d: number) => [
    f.at(d * flat, y, z),
    f.at(d * w, shoulder, z),
    f.at(d * w, b + 0.026, z),
    f.at(d * w * 0.75, b, z),
  ];
  return [...side(1), ...side(-1).reverse()];
}
/** @param m - Current stock writer. @param f - Drawing frame.
 * @param a - Aft profile. @param b - Fore profile. @param close - Which end faces are exposed.
 * Use each profile centre as the outward-normal reference. */
function loft(m: Metal, f: Frame, a: Section, b: Section, close = 0) {
  const x = section(f, a),
    y = section(f, b);
  for (const [i, v] of x.entries()) {
    const j = (i + 1) % x.length,
      q = x[j],
      r = y[j],
      s = y[i];
    if (!q || !r || !s) throw Error("Mismatched Delta-7 stations");
    const ca = f.at(0, (a[2] + a[4]) / 2, a[0]),
      cb = f.at(0, (b[2] + b[4]) / 2, b[0]);
    m.sheet(sub(mid(v, q), ca), v, q, r, s);
    if (close & 1) m.sheet([0, 0, -1], ca, v, q);
    if (close & 2) m.sheet(front, cb, s, r);
  }
}

/** A thin flat strip on a locally planar panel. Its long direction may
 * be diagonal, the width is measured along the supplied transverse vector.
 * @param m - Current paint. @param a - First end. @param b - Last end.
 * @param side - Displacement from centre to one side. */
function strip(m: Metal, a: Vec3, b: Vec3, side: Vec3) {
  m.sheet(up, sub(a, side), sub(b, side), add(b, side), add(a, side));
}

/** @param p - Planform and livery. @param f - Drawing. @param put - Cut list.
 * @param d - Reflection sign. Construct the two fixed wing panels from the
 * same planform. Only the port root receives a genuine equipment cutout. */
function wing(p: Delta7Controls, f: Frame, put: Put, d: number) {
  const id = d < 0 ? "port" : "starboard",
    parent = id + ".wing";
  const { beam, at } = f,
    paint = p.inverse ? "ivory" : "accent",
    flash = p.inverse ? "accent" : "ivory";
  const a = (x: number, y: number, z: number) => at(d * x, y, z);
  // Modest clipped trailing corners precede a long straight sweep to the
  // neck. Leave 14 cm of facet at the front so both bevels stay nondegenerate.
  const outer = (z: number) =>
    z < -2.69 ? beam + ((z + 2.69) * p.chord) / 0.35 : 0.75 + ((beam - 0.75) * (2.23 - z)) / 4.92;
  const flat = (z: number) => outer(z) - p.edge;
  const cut = d < 0 && !p.central;
  const { halfWidth: w, halfLength: l } = astromechBay;
  const z = f.lip[2],
    inner = Math.abs(f.lip[0]) - w,
    outerCut = Math.abs(f.lip[0]) + w;
  const ranges = cut
    ? ([
        [-3.04, -2.69],
        [-2.69, z - l],
        [z - l, z + l],
        [z + l, 2.23],
      ] as const)
    : ([
        [-3.04, -2.69],
        [-2.69, 2.23],
      ] as const);
  // All horizontal layers use the same station breaks. Nothing above or
  // below the hole is generated, even at low detail and minimum span.
  put(parent, "wing", "keel", a(1.19, -0.07, -1), paint, (m) => {
    for (const [u, v] of ranges) {
      const hole = cut && u === z - l;
      const skin = (x1: number, x2: number, x3: number, x4: number) => {
        m.sheet(up, a(x1, 0, u), a(x2, 0, u), a(x3, 0, v), a(x4, 0, v));
        m.sheet([0, -1, 0], a(x1, -0.18, u), a(x2, -0.18, u), a(x3, -0.18, v), a(x4, -0.18, v));
      };
      if (hole) skin(0.61, inner, inner, 0.61);
      skin(hole ? outerCut : 0.61, flat(u), flat(v), hole ? outerCut : 0.61);
      m.sheet(
        up,
        a(flat(u), 0, u),
        a(outer(u), -0.048, u),
        a(outer(v), -0.048, v),
        a(flat(v), 0, v),
      );
      m.sheet(
        [0, -1, 0],
        a(flat(u), -0.18, u),
        a(outer(u), -0.11, u),
        a(outer(v), -0.11, v),
        a(flat(v), -0.18, v),
      );
    }
    m.sheet(
      front,
      a(0.61, 0, 2.23),
      a(0.75, -0.048, 2.23),
      a(0.75, -0.11, 2.23),
      a(0.61, -0.18, 2.23),
    );
  });
  put(id + ".leading", "shoulder", parent, a(1.2, -0.076, -0.31), "graphite", (m) => {
    for (const [u, v] of ranges)
      m.sheet(
        [d, 0, 0],
        a(outer(u), -0.048, u),
        a(outer(u), -0.11, u),
        a(outer(v), -0.11, v),
        a(outer(v), -0.048, v),
      );
  });
  // The exposed trailing edge is a deep mechanical strip, not a solid
  // rectangle of painted wing. Each rib is selectable inside one batch.
  const end = flat(-3.04);
  block(put, id + ".bay", "bay", parent, "graphite", a((end + 0.61) / 2, -0.09, -3.029), [
    end - 0.61,
    0.174,
    0.05,
  ]);
  for (let i = 0; i < p.grilles; i++) {
    const x = 1.014 + ((end - 1.05) * (i + 0.5)) / p.grilles;
    block(
      put,
      id + ".grille" + String(i),
      "rib",
      id + ".bay",
      i % 3 === 0 ? "cast" : "steel",
      a(x, -0.087, -3.063),
      [0.027, 0.132, 0.024],
      1,
    );
  }
  for (const y of [-0.036, -0.14])
    pipe(
      put,
      id + (y < -0.1 ? ".bus" : ".lead"),
      "conduit",
      id + ".bay",
      "steel",
      a(1.01, y, -3.069),
      a(end - 0.016, y, -3.069),
      0.008,
      0,
    );
  // Axial linework tracks the widest admissible port opening; a painter
  // may change seam count without ever moving the functional cut.
  for (let i = 0; i < p.seams; i++) {
    const v = -2.88 + (4.77 * (i + 0.5)) / p.seams;
    if (cut && Math.abs(v - z) < l + 0.061) continue;
    put(
      id + ".divide" + String(i),
      "seam",
      parent,
      a((flat(v) + 0.61) / 2, 0.004, v),
      "cast",
      (m) => {
        strip(m, a(0.614, 0.004, v), a(flat(v) - 0.004, 0.004, v), [0, 0, 0.0045]);
      },
      1,
    );
  }
  if (p.markings) {
    // Squared return with diagonal end, a thin inner keyline and tip tile.
    // Each rail is parameterized in local metres, not stretched with the span.
    const x = 1.13,
      r = p.stripe * 0.0022;
    put(id + ".flash", "stripe", parent, a(x, 0.002, -2.149), flash, (m) => {
      m.sheet(
        up,
        a(x, 0.002, -1.554),
        a(x + r, 0.002, -1.554),
        a(x + r, 0.002, -2.765),
        a(x, 0.002, -2.941),
      );
      m.sheet(
        up,
        a(x + r, 0.002, -1.554),
        a(1.764, 0.002, -1.554),
        a(1.57, 0.002, -1.554 - r * 0.63),
        a(x + r, 0.002, -1.554 - r * 0.63),
      );
      m.sheet(
        up,
        a(x + r, 0.002, -2.765),
        a(end - 0.05, 0.002, -2.636),
        a(end - 0.16, 0.002, -2.864),
        a(x, 0.002, -2.941),
      );
      m.sheet(up, a(0.612, 0.002, 0.038), a(0.772, 0.002, 0.28), a(0.623, 0.002, 2.19));
    });
    put(
      id + ".fillet",
      "trim",
      parent,
      a(x - 0.034, 0.003, -2.18),
      "brass",
      (m) => {
        strip(m, a(x - 0.036, 0.003, -1.59), a(x - 0.036, 0.003, -2.955), [0.008, 0, 0]);
        strip(m, a(x - 0.036, 0.003, -2.955), a(end - 0.21, 0.003, -2.885), [0, 0, 0.008]);
      },
      1,
    );
  }
  // Double rows of corner plates and their reveals. Keep aft of both
  // possible receivers. Contrasts are paint, not baked light.
  for (let i = 0; i < 3; i++) {
    const x = 1.433 + i * 0.166;
    block(
      put,
      id + ".hatch" + String(i),
      "skin",
      parent,
      "cast",
      a(x, 0.003, -2.13),
      [0.152, 0.009, 0.562],
      1,
    );
    block(
      put,
      id + ".hatch" + String(i) + ".door",
      "skin",
      id + ".hatch" + String(i),
      paint,
      a(x, 0.008, -2.13),
      [0.143, 0.006, 0.548],
      1,
    );
    for (const sign of sides)
      pipe(
        put,
        id + ".hatch" + String(i) + (sign < 0 ? ".pin" : ".stud"),
        "fixture",
        id + ".hatch" + String(i),
        "steel",
        a(x, 0.009, -2.13 + 0.23 * sign),
        a(x, 0.014, -2.13 + 0.23 * sign),
        0.009,
        0,
      );
  }
  // Paired low blisters interrupt the otherwise uninterrupted outer panel.
  const hood = id + ".hood";
  pipe(
    put,
    hood,
    "fixture",
    parent,
    paint,
    a(0.94, -0.014, 0.078),
    a(0.94, -0.014, 0.505),
    0.023,
    2,
    0.074,
  );
  pipe(
    put,
    hood + ".cap",
    "cap",
    hood,
    "graphite",
    a(0.94, -0.014, 0.5),
    a(0.94, -0.014, 0.607),
    0.056,
    1,
    0.034,
  );
  for (let i = 0; i < 5; i++)
    block(
      put,
      id + ".vent" + String(i),
      "vent",
      parent,
      "graphite",
      a(0.823, 0.002, -0.448 + i * 0.044),
      [0.14, 0.009, 0.017],
      1,
    );
}

/** @param p - Drawing choices. @param f - Unscaled frame. @param put - Cut list.
 * All forebody sections are below eye level. Section breaks occur at the
 * same planes as the service walls so no fuselage surface plugs the socket. */
export function airframe(p: Delta7Controls, f: Frame, put: Put) {
  const { at } = f;
  const coat: Finish = p.inverse ? "accent" : "ivory",
    flash = p.inverse ? "ivory" : "accent";
  put("keel", "keel", undefined, at(0, -0.326, -2.27), "shell", (m) => {
    m.box(at(0, -0.326, -2.27), [1.22, 0.084, 1.78]);
  });
  const fore: Section = [2.23, 0.61, -0.18, 0.004, 0.065, p.spine * 0.48],
    tip: Section = [4, p.tip / 2, -0.112, -0.053, -0.022, p.tip * 0.29],
    sill: Section = [-1.38, 0.61, -0.284, 0.015, 0.388, 0.433];
  put("nose", "nose", "keel", at(0, -0.044, 2.85), coat, (m) => {
    loft(m, f, fore, tip, 2);
  });
  const z = f.lip[2],
    { halfLength: l, halfWidth: w } = astromechBay;
  if (!p.central) {
    const neck: Section = [0.56, 0.61, -0.234, 0.013, 0.154, p.spine];
    put("trunk", "shell", "keel", at(0, 0.01, 0.39), coat, (m) => {
      loft(m, f, sill, neck, 1);
      loft(m, f, neck, fore);
    });
  } else {
    const s: Section = [z - l, 0.61, -0.25, 0.019, 0.274, 0.478],
      t: Section = [z + l, 0.61, -0.24, 0.019, 0.274, 0.478];
    put("trunk", "shell", "keel", at(0, 0.014, 0.37), coat, (m) => {
      loft(m, f, sill, s, 3);
      loft(m, f, t, fore, 1);
      for (const d of sides) {
        const u = at(d * w, 0.274, z - l),
          v = at(d * w, 0.274, z + l);
        m.sheet(up, u, v, at(d * 0.478, 0.274, z + l), at(d * 0.478, 0.274, z - l));
        m.sheet(
          up,
          at(d * 0.478, 0.274, z - l),
          at(d * 0.478, 0.274, z + l),
          at(d * 0.61, 0.019, z + l),
          at(d * 0.61, 0.019, z - l),
        );
        m.sheet(
          [0, -1, 0],
          at(d * w, -0.24, z - l),
          at(d * w, -0.24, z + l),
          at(d * 0.61, -0.24, z + l),
          at(d * 0.61, -0.24, z - l),
        );
      }
    });
  }
  // Raise a narrow folded strip along the ivory central ridge. It ends
  // forward of the optional centre socket. Narrow brass labels track its run.
  const z0 = p.central ? z + l + 0.065 : -1.38;
  const high = (v: number) =>
    p.central
      ? 0.274 - ((v - z - l) * 0.209) / (2.23 - z - l)
      : v < 0.56
        ? 0.388 - ((v + 1.38) * 0.234) / 1.94
        : 0.154 - ((v - 0.56) * 0.089) / 1.67;
  const ridge = (v: number) => at(0, high(v) + 0.03, v);
  for (const d of sides) {
    const key = d < 0 ? "port" : "starboard";
    wing(p, f, put, d);
    const edge = (v: number) =>
      at(d * (0.5 - (0.27 * (v - z0)) / (2.23 - z0)) * p.spine, high(v) + 0.002, v);
    put(key + ".crest", "spine", "trunk", edge(0.4), coat, (m) => {
      for (const [a, b] of [
        [z0, 0.56],
        [0.56, 2.23],
      ] as const)
        m.sheet(up, ridge(a), ridge(b), edge(b), edge(a));
      m.sheet(front, ridge(2.23), edge(2.23), at(0, high(2.23), 2.23));
    });
    put(
      key + ".bead",
      "trim",
      "trunk",
      edge(0.78),
      "brass",
      (m) => {
        strip(m, edge(0.57), edge(1.841), [0.013, 0, 0]);
      },
      1,
    );
    if (p.markings && !p.central) {
      // Interrupted upper band at the base of the windscreen. Paint uses
      // the same folded loft as the plate, carried slightly above the skin.
      const v = (z: number, r: number) => {
        const width = 0.433 + ((p.spine - 0.433) * (z + 1.38)) / 1.94;
        return at(d * width * r, high(z) + 0.004, z);
      };
      put(key + ".chevron", "stripe", "trunk", v(-1.189, 0.5), flash, (m) => {
        m.sheet(up, v(-1.345, 0.49), v(-1.28, 1), v(-1.05, 1), v(-1.135, 0.49));
        m.sheet(
          up,
          add(ridge(-1.349), [0, 0.003, 0]),
          add(edge(-1.346), [0, 0.004, 0]),
          add(edge(-1.135), [0, 0.004, 0]),
          add(ridge(-1.135), [0, 0.003, 0]),
        );
        m.sheet(
          up,
          add(edge(-1.346), [0, 0.004, 0]),
          v(-1.345, 0.49),
          v(-1.135, 0.49),
          add(edge(-1.135), [0, 0.004, 0]),
        );
      });
    }
    for (let i = 0; i < 6; i++) {
      const v = 0.07 + 0.34 * i;
      const h = high(v),
        flat =
          v < 0.56
            ? p.spine + ((0.433 - p.spine) * (0.56 - v)) / 1.94
            : p.spine * (1 - (0.52 * (v - 0.56)) / 1.67);
      const width = p.central
        ? 0.478 + ((0.48 * p.spine - 0.478) * (v - z - l)) / (2.23 - z - l)
        : flat;
      const sideHeight = p.central
        ? 0.019 - ((v - z - l) * 0.015) / (2.23 - z - l)
        : v < 0.56
          ? 0.015 - ((v + 1.38) * 0.002) / 1.94
          : 0.013 - ((v - 0.56) * 0.009) / 1.67;
      put(
        key + ".joint" + String(i),
        "seam",
        "trunk",
        at(d * width, h, v),
        "cast",
        (m) => {
          strip(m, add(edge(v), [0, 0.002, 0]), at(d * width, h + 0.003, v), [0, 0, 0.004]);
          strip(
            m,
            at(d * width, h + 0.003, v),
            at(d * 0.609, sideHeight + 0.004, v),
            [0, 0, 0.004],
          );
        },
        1,
      );
    }
  }
  // Low, tapering aft fairing behind the seat, with the fin rising from
  // the centreline instead of continuing the cockpit silhouette into a fork.
  const blunt: Section = [-4, 0.167, -0.119, -0.026, 0.188, 0.061],
    arc: Section = [-3.49, 0.575, -0.283, 0.042, 0.555, 0.142],
    rear: Section = [-3.16, 0.61, -0.325, 0.182, 0.643, 0.235];
  put("tail", "shell", "keel", at(0, 0.16, -3.49), coat, (m) => {
    loft(m, f, blunt, arc, 1);
    loft(m, f, arc, rear, 2);
  });
  put("fin", "vane", "tail", at(0, p.fin / 2, -3.635), coat, (m) => {
    for (const d of sides) {
      const x = 0.045 * d;
      m.sheet(
        [d, 0, 0],
        at(x, 0.066, -3.998),
        at(x, 0.057, -3.19),
        at(x, p.fin * 0.816, -3.19),
        at(x, p.fin, -3.998),
      );
      m.sheet(
        up,
        at(x, p.fin, -3.998),
        at(x, p.fin * 0.816, -3.19),
        at(0, p.fin * 0.816, -3.19),
        at(0, p.fin, -3.998),
      );
    }
    m.sheet(
      [0, 0, -1],
      at(-0.045, 0.095, -3.998),
      at(0.045, 0.095, -3.998),
      at(0.045, p.fin, -3.998),
      at(-0.045, p.fin, -3.998),
    );
    m.sheet(
      front,
      at(-0.045, 0.096, -3.19),
      at(0.045, 0.096, -3.19),
      at(0.045, p.fin * 0.816, -3.19),
      at(-0.045, p.fin * 0.816, -3.19),
    );
  });
  for (const d of sides) {
    put(
      d < 0 ? "port.band" : "starboard.band",
      "stripe",
      "fin",
      at(d * 0.046, p.fin * 0.6, -3.792),
      flash,
      (m) => {
        const s = d * 0.046;
        m.sheet(
          [d, 0, 0],
          at(s, 0.17, -3.996),
          at(s, 0.47, -3.313),
          at(s, p.fin * 0.82, -3.313),
          at(s, p.fin * 0.45, -3.996),
        );
      },
    );
  }
}

/** @param p - Nacelle sizing. @param f - Drawing frame. @param put - Cut list.
 * The rear pair are short, broad and slung UNDER the root, not above it.
 * Leave the centre of the annular outlet open to a recessed emissive floor. */
export function drives(p: Delta7Controls, f: Frame, put: Put) {
  const { at } = f,
    r = p.radius;
  for (const d of sides) {
    const key = (d < 0 ? "port" : "starboard") + ".engine",
      x = (d * p.spacing) / 2;
    const c = (z: number) => at(x, -0.427, z);
    put(key, "pod", "keel", c(-2.57), "shell", (m) => {
      m.tube(c(-3.533), c(-2.07), r, r, m.n(40, 22, 12), false);
      m.tube(c(-2.07), c(-1.637), r, r * 0.24, m.n(40, 22, 12));
    });
    put(key + ".lip", "ring", key, c(-3.535), "steel", (m) => {
      m.ring(c(-3.535), up, across, r * 1.025, r * 0.88, m.n(40, 22, 12));
      m.tube(c(-3.535), c(-3.449), r * 1.025, r * 1.025, m.n(40, 22, 12), false);
    });
    put(key + ".liner", "outlet", key, c(-3.39), "graphite", (m) => {
      const n = m.n(40, 22, 12);
      for (let i = 0; i < n; i++) {
        const radial = (t: number): Vec3 => [Math.sin((t * tau) / n), Math.cos((t * tau) / n), 0];
        const a = radial(i),
          b = radial(i + 1);
        m.sheet(
          mul(a, -1),
          add(c(-3.535), mul(a, r * 0.88)),
          add(c(-3.535), mul(b, r * 0.88)),
          add(c(-3.254), mul(b, r * 0.65)),
          add(c(-3.254), mul(a, r * 0.65)),
        );
      }
    });
    put(key + ".aperture", "glow", key, c(-3.255), "exhaust", (m) => {
      m.ring(c(-3.255), up, across, r * 0.66, 0, m.n(40, 22, 12));
    });
    pipe(put, key + ".hub", "cap", key, "dark", c(-3.365), c(-3.245), r * 0.248, 1, r * 0.389);
    for (let i = 0; i < p.ribCount; i++) {
      const z = -3.415 + (i * 0.34) / p.ribCount;
      put(
        key + ".band" + String(i),
        "ring",
        key,
        c(z),
        "cast",
        (m) => {
          m.tube(c(z), c(z + 0.019), r * 1.012, r * 1.012, m.n(40, 22, 12), false);
        },
        1,
      );
    }
    for (let i = 0; i < p.vanes; i++) {
      const v = (i * tau) / p.vanes;
      const edge = (s: number, z: number) => at(x + Math.sin(v) * s, -0.427 + Math.cos(v) * s, z);
      pipe(
        put,
        key + ".flute" + String(i),
        "rib",
        key,
        "steel",
        edge(r * 0.865, -3.519),
        edge(r * 0.672, -3.285),
        0.004,
        0,
      );
    }
    pipe(
      put,
      key + ".line",
      "conduit",
      key,
      "copper",
      at(x + d * r * 0.75, -0.427 - r * 0.656, -3.04),
      at(x + d * r * 0.75, -0.427 - r * 0.656, -2.274),
      0.012,
      1,
    );
    for (const z of [-2.989, -2.206]) {
      const rib = z < -2.5 ? "aft" : "fore";
      put(key + "." + rib, "ring", key, c(z), "accent", (m) => {
        m.tube(c(z), c(z + 0.102), r * 1.013, r * 1.013, m.n(36, 18, 10), false);
      });
    }
  }
}

/** @param p - Skid depth. @param f - Deck contacts. @param put - Cut list.
 * Three inclined legs and smaller braces converge on replaceable shoes;
 * contact is measured on the underside, not at a fictitious retracted foot. */
export function landingGear(p: Delta7Controls, f: Frame, put: Put) {
  for (const { id, top, base } of f.feet) {
    const pad = id + ".shoe",
      post = id + ".post";
    block(put, pad, "shoe", "keel", "graphite", base, [0.23, 0.1, p.shoe]);
    pipe(put, post, "leg", pad, "cast", add(base, [0, 0.057, 0]), top, 0.056, 2, 0.039);
    pipe(
      put,
      id + ".piston",
      "conduit",
      post,
      "steel",
      add(base, [0, 0.069, 0]),
      mix(base, top, 0.44),
      0.061,
      1,
      0.053,
    );
    for (const d of sides) {
      const s = id === "fore" ? 1 : -1;
      pipe(
        put,
        id + (d < 0 ? ".outer" : ".inner"),
        "brace",
        post,
        "graphite",
        add(base, [d * 0.074, 0.063, s * 0.12]),
        add(top, [d * 0.079, 0, s * 0.327]),
        0.022,
        1,
      );
    }
    pipe(
      put,
      id + ".pivot",
      "hinge",
      pad,
      "cast",
      add(base, [-0.109, 0.053, 0]),
      add(base, [0.109, 0.053, 0]),
      0.048,
    );
  }
}
