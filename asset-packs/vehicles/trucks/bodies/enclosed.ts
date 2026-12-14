import type { V } from "../mesh";
import { flank, samples, sides } from "./frame";
import type { Bed } from "./frame";

/** @param b - Supported enclosure. @param edge - Positive sheet coordinate.
 * @param start - First clear station. @param length - Available length.
 * Paint a simple industrial livery at a fixed offset from each side. A
 * sloping band is constructed in the tangent plane, retaining the same
 * apparent thickness for both wheelbases and both sides of a truck. */
export function graphics(b: Bed, edge: number, start: number, length: number) {
  const { p, H } = b;
  if (p.bodyStripe === "none") return;
  const y = (H * p.stripeHeight) / 100,
    z = start + length / 2;
  for (const e of sides) {
    const key = flank(e) + "Graphic",
      x = e * (edge + 0.0035);
    if (p.bodyStripe === "belt" || p.bodyStripe === "double") {
      b.box(key, "Marking", "accent", [x, y, z], [0.009, H * 0.071, length]);
      if (p.bodyStripe === "double")
        b.box(
          key + ".line",
          "Marking",
          "accent",
          [x, y - 0.066 * H, z],
          [0.008, H * 0.024, length],
        );
    } else {
      const chevron = p.bodyStripe === "chevron",
        n = chevron ? 4 : 3;
      for (let i = 0; i < n; i++) {
        const q = z + (i - (n - 1) / 2) * length * 0.15;
        const rise = H * Math.min(0.27, Math.min(p.stripeHeight, 100 - p.stripeHeight) / 120);
        const width = Math.min(H * 0.081, length * 0.049);
        b.beam(
          key + String(i),
          "Marking",
          "accent",
          [x, y - rise, q - length * 0.073],
          [x, y + (chevron ? 0 : rise), q + length * 0.073],
          0.008,
          width,
        );
        if (chevron)
          b.beam(
            key + String(i) + ".return",
            "Marking",
            "accent",
            [x, y + rise, q - length * 0.073],
            [x, y, q + length * 0.073],
            0.008,
            width,
          );
      }
    }
  }
}

/** @param b - Closed box. @param h - Door frame height.
 * The door is the rear wall itself. The centre gasket, keepers, handles
 * and hinge knuckles are separate targets. No hidden solid fills the opening. */
function closure(b: Bed, h: number) {
  const { X, W, p } = b;
  const width = W - 0.082;
  b.group("closure", "Frame", [0, 0, 0]);
  if (p.rearDoors === "barn") {
    b.box("closure.gasket", "Seal", "rubber", [0, h / 2, 0.021], [0.035, h, 0.047]);
    for (const e of sides) {
      const x = e * (width / 4 + 0.005),
        id = "closure." + flank(e);
      b.box(id, "Door", "body", [x, h / 2, 0.033], [width / 2 - 0.021, h, 0.064]);
      for (let i = 0; i < p.doorBars; i++) {
        const u = (e * width * (i + 0.55)) / (2 * p.doorBars),
          key = id + ".rod" + String(i);
        b.rod(key, "LockBar", "steel", [u, 0.047, -0.035], [u, h - 0.047, -0.035], 0.021);
        for (let j = 0; j < 4; j++)
          b.box(
            key + ".clamp" + String(j),
            "Casting",
            "gear",
            [u, 0.053 + ((h - 0.106) * j) / 3, -0.027],
            [0.079, 0.051, 0.059],
            1,
          );
        b.box(
          key + ".latch",
          "Handle",
          "chrome",
          [u + e * 0.057, h * 0.37, -0.072],
          [0.163, 0.043, 0.04],
          1,
        );
      }
      for (let i = 0; i < p.doorHinges; i++) {
        const y = ((i + 0.5) * h) / p.doorHinges;
        b.add(
          id + ".hinge" + String(i),
          "Hinge",
          [e * X, y, 0],
          ["steel", "chrome"],
          (m) => {
            b.block(m, "steel", [e * (X - 0.089), y, -0.014], [0.168, 0.053, 0.026]);
            m.rod(
              "chrome",
              b.point([e * (X - 0.049), y - 0.05, -0.024]),
              b.point([e * (X - 0.049), y + 0.05, -0.024]),
              0.02,
              samples(m, 10),
            );
          },
          1,
        );
      }
    }
  } else {
    const roller = p.rearDoors === "roller";
    b.box(
      "closure.panel",
      roller ? "Shutter" : "Panel",
      roller ? "steel" : "body",
      [0, h / 2, 0.033],
      [width, h, 0.064],
    );
    if (roller) {
      const count = Math.max(6, Math.round(h / 0.088));
      for (let i = 1; i < count; i++)
        b.box(
          "closure.panel.joint" + String(i),
          "Rib",
          "gear",
          [0, (i * h) / count, -0.001],
          [width, 0.011, 0.007],
          i % 2 ? 0 : 1,
        );
      b.box("closure.panel.grip", "Handle", "black", [0, 0.17, -0.022], [0.35, 0.044, 0.051]);
    }
  }
  if (p.rearOutline)
    for (const e of sides) {
      b.box(
        "closure.strip" + flank(e),
        "Reflector",
        "red",
        [e * (X - 0.025), h / 2, -0.011],
        [0.037, h, 0.012],
        1,
      );
      b.box(
        "closure.edge" + flank(e),
        "Reflector",
        "red",
        [0, e < 0 ? 0.017 : h - 0.017, -0.013],
        [width, 0.034, 0.012],
        1,
      );
    }
}

/** @param b - Enclosed body. Corners belong to a shared perimeter frame.
 * A reefer reserves part of the bed for a nose-mounted condenser. A curtain
 * gives up a share of its vertical envelope to the sprung roof. */
export function enclosure(b: Bed) {
  const { L, W, H, X, p, d } = b;
  const fabric = d.bodyKind === "tarp",
    container = d.bodyKind === "container";
  const reserve = d.bodyKind === "reefer" ? Math.min(0.39, L * 0.146) : 0;
  const end = L - reserve,
    rise = fabric ? 0.0018 * p.tarpCrown * H : 0,
    h = H - rise - 0.043;
  closure(b, h);
  b.box(
    "front",
    "Panel",
    fabric ? "canvas" : "body",
    [0, h / 2, end - 0.031],
    [W - 0.074, h, 0.062],
  );
  for (const e of sides) {
    const x = e * (X - 0.027),
      key = flank(e) + "Frame";
    b.box(key, "Rail", "steel", [x, h + 0.009, end / 2], [0.068, 0.067, end]);
    b.box(key + ".lower", "Rail", "steel", [x, 0.037, end / 2], [0.061, 0.076, end]);
    for (const k of sides) {
      const q = k < 0 ? 0.03 : end - 0.03,
        id = key + (k < 0 ? ".rear" : ".front");
      b.box(id, "Frame", container ? "body" : "steel", [x, h / 2, q], [0.069, h, 0.068]);
      if (container && p.cornerCastings)
        for (const i of sides) {
          const y = i > 0 ? h : 0.034;
          b.add(id + ".corner" + flank(i), "Casting", [x, y, q], ["gear", "void"], (m) => {
            b.block(m, "gear", [x, y, q], [0.107, 0.123, 0.143]);
            if (m.level < 2) b.block(m, "void", [x + e * 0.054, y, q], [0.005, 0.047, 0.079]);
          });
        }
    }
  }
  if (fabric) curtains(b, h, rise);
  else {
    b.box("roof", "Panel", "body", [0, h + 0.016, end / 2], [W - 0.07, 0.051, end]);
    for (const e of sides) cladding(b, e, end, h, container);
    if (!container) graphics(b, X - 0.002, 0.067, end - 0.134);
  }
  if (reserve > 0) cooler(b, end, reserve);
}

/** @param b - Unit drawing. @param e - Side sign. @param end - Front station.
 * @param h - Side height. @param container - Use deep corrugated sheet.
 * The raised folds are trapezoids rather than black lines on a coloured slab.
 * Each rib has its own surface ID, independent of tessellation. */
function cladding(b: Bed, e: number, end: number, h: number, container: boolean) {
  const { p, X } = b;
  const corr = container || p.wallStyle === "corrugated",
    plank = p.wallStyle === "plank";
  const ribs = container ? p.containerRibs : p.wallRibs;
  const key = flank(e) + "Wall",
    depth = corr ? 0.039 : 0.016;
  const x = e * (X - depth - 0.007);
  b.box(
    key,
    "Panel",
    plank ? "wood" : "body",
    [x - e * 0.019, h / 2, end / 2],
    [0.038, h, end - 0.091],
  );
  if (plank) {
    const step = (h - 0.109) / ribs;
    for (let i = 0; i < ribs; i++)
      b.box(
        key + ".plank" + String(i),
        "Board",
        "wood",
        [x + e * 0.006, 0.072 + (i + 0.5) * step, end / 2],
        [0.016, step * 0.87, end - 0.11],
        1,
      );
  } else if (corr || p.wallStyle === "ribbed") {
    const step = (end - 0.11) / ribs;
    for (let i = 0; i < ribs; i++) {
      const z = 0.055 + (i + 0.5) * step,
        key2 = key + ".rib" + String(i);
      if (!corr) {
        b.box(
          key2,
          "Rib",
          "steel",
          [x + (e * depth) / 2, h / 2, z],
          [depth + 0.001, h - 0.064, Math.min(0.031, step * 0.5)],
          1,
        );
        for (const j of [0.115, 0.885])
          b.box(
            key2 + ".stud" + String(Math.round(j * 1000)),
            "Casting",
            "chrome",
            [x + e * depth, j * h, z],
            [0.009, 0.013, 0.013],
            0,
          );
      } else
        b.add(
          key2,
          "Rib",
          [x, 0, z],
          ["body"],
          (m) => {
            /** @param a - Slope side. @param y - Edge height. @param outer - Ridge or foot.
             * @returns One corner of a trapezoidal flute. Its feet meet the sheet exactly. */
            const v = (a: number, y: number, outer: boolean) =>
              b.point([x + e * (outer ? depth : 0), y, z + a * step * (outer ? 0.235 : 0.37)]);
            const top = h - 0.016;
            m.face(
              "body",
              [e, 0, 0],
              v(-1, 0, true),
              v(-1, top, true),
              v(1, top, true),
              v(1, 0, true),
            );
            for (const a of sides)
              m.face(
                "body",
                [0, 0, a],
                v(a, 0, true),
                v(a, top, true),
                v(a, top, false),
                v(a, 0, false),
              );
          },
          1,
        );
    }
  }
  if (p.sideDoor && !container && e > 0) {
    const w = Math.min(0.89, end * 0.36),
      q = end - w * 0.69;
    b.box(key + ".access", "Door", "gear", [X + 0.018, h * 0.46, q], [0.043, h * 0.87, w]);
    b.box(
      key + ".access.skin",
      "Panel",
      "body",
      [X + 0.04, h * 0.46, q],
      [0.023, h * 0.83, w - 0.048],
    );
    b.box(
      key + ".access.handle",
      "Handle",
      "black",
      [X + 0.066, h * 0.41, q - w * 0.33],
      [0.044, 0.127, 0.045],
      1,
    );
    for (const i of sides)
      b.box(
        key + ".access." + flank(i),
        "Hinge",
        "steel",
        [X + 0.059, h * (0.46 + i * 0.31), q + w * 0.41],
        [0.037, 0.062, 0.101],
        1,
      );
  }
}

/** @param b - Curtainsider. @param h - Cap rail height. @param rise - Arch rise.
 * Use a parabolic roof through both rails. Side tension alters the sag between
 * supports. The crease field vanishes on each shared rib and at both hems. */
function curtains(b: Bed, h: number, rise: number) {
  const { X, L, p } = b;
  b.add("roof", "Canopy", [0, h, L / 2], ["canvas"], (m) => {
    const n = m.level === 0 ? 20 : m.level === 1 ? 10 : 4;
    /** @param u - Signed fraction across roof. @param z - Station.
     * @returns Arch with the same rail height at either end. */
    const v = (u: number, z: number) => b.point([u * X, h + 0.014 + rise * (1 - u * u), z]);
    for (let j = 0; j < n; j++) {
      const a = (2 * j) / n - 1,
        c = (2 * (j + 1)) / n - 1;
      m.face("canvas", [0, 1, 0], v(a, 0), v(c, 0), v(c, L), v(a, L));
      for (const e of sides) {
        const q = e < 0 ? 0 : L;
        m.face(
          "canvas",
          [0, 0, e],
          v(a, q),
          v(c, q),
          b.point([X * c, h, q]),
          b.point([X * a, h, q]),
        );
      }
    }
  });
  const n = p.tarpRibs,
    step = (L - 0.104) / n;
  for (const e of sides) {
    const x = e * (X - 0.012),
      id = flank(e) + "Curtain";
    b.group(id, "Curtain", [x, 0, 0]);
    for (let k = 0; k < n; k++) {
      const start = 0.052 + k * step,
        key = id + ".bay" + String(k);
      b.add(key, "Curtain", [x, h / 2, start], ["canvas"], (m) => {
        const nu = m.level === 0 ? 10 : m.level === 1 ? 4 : 2,
          nv = m.level === 0 ? 9 : m.level === 1 ? 4 : 2;
        /** @param i - Horizontal knot. @param j - Vertical knot.
         * @returns Surface point. Short diagonal creases gather near the buckle
         * line. The sag points inward so fittings and graphics stay exposed. */
        function v(i: number, j: number): V {
          const u = i / nu,
            y = j / nv;
          const pocket = Math.sin(Math.PI * u) * Math.sin(Math.PI * y);
          const ripple = Math.sin(4 * Math.PI * u + 7 * y + k * 1.71) * Math.cos(9 * y);
          const fold = pocket * (0.008 + 0.00067 * (100 - p.tarpTension)) * (1 + 0.59 * ripple);
          return b.point([x - e * fold, y * h, start + step * u]);
        }
        for (let i = 0; i < nu; i++)
          for (let j = 0; j < nv; j++) {
            const a = v(i, j),
              c = v(i + 1, j + 1);
            m.face("canvas", [e, 0, 0], a, v(i + 1, j), c);
            m.face("canvas", [e, 0, 0], a, c, v(i, j + 1));
          }
      });
      b.box(
        key + ".stay",
        "Rib",
        "canvas",
        [x, 0.5 * h, start],
        [0.018, h, Math.min(0.038, step * 0.27)],
        1,
      );
      if (p.tarpBuckles) {
        const q = start + step / 2;
        b.box(
          key + ".tie",
          "Strap",
          "black",
          [x + e * 0.013, h * 0.099, q],
          [0.016, h * 0.198, 0.04],
          1,
        );
        b.box(
          key + ".tie.lock",
          "Buckle",
          "chrome",
          [x + e * 0.026, h * 0.079, q],
          [0.024, 0.081, 0.053],
          0,
        );
      }
    }
  }
  graphics(b, X - 0.008, 0.062, L - 0.124);
}

/** @param b - Insulated van. @param z - Nose bulkhead. @param depth - Reserved projection.
 * The condenser must stay within the forward envelope even with a short cab gap. */
function cooler(b: Bed, z: number, depth: number) {
  const { X, W, H, p } = b,
    h = (H * p.reeferHeight) / 100,
    y = H - h * 0.58;
  b.box("cooler", "Cooler", "white", [0, y, z + depth * 0.44], [W * 0.83, h, depth * 0.9]);
  b.box(
    "cooler.intake",
    "Grille",
    "gunmetal",
    [0, y - h * 0.09, z + depth * 0.89],
    [W * 0.77, h * 0.67, depth * 0.053],
  );
  for (const e of sides)
    for (let i = 0; i < 6; i++)
      b.box(
        "cooler." + flank(e) + String(i),
        "Rib",
        "black",
        [e * X * 0.832, y + h * (i - 2.5) * 0.11, z + depth * 0.44],
        [0.012, h * 0.054, depth * 0.69],
        1,
      );
  const step = (W * 0.74) / p.reeferFans;
  for (let i = 0; i < p.reeferFans; i++) {
    const x = (i + 0.5 - p.reeferFans / 2) * step,
      q = z + depth * 0.921,
      r = Math.min(step * 0.46, h * 0.29);
    b.add(
      "cooler.fan" + String(i),
      "Fan",
      [x, y, q],
      ["void", "steel", "rim"],
      (m) => {
        m.rod(
          "void",
          b.point([x, y - h * 0.09, q - 0.006]),
          b.point([x, y - h * 0.09, q]),
          r,
          samples(m, 26),
        );
        m.rod(
          "rim",
          b.point([x, y - h * 0.09, q]),
          b.point([x, y - h * 0.09, q + 0.015]),
          r * 0.19,
          samples(m, 16),
        );
        if (!m.level)
          for (let j = 0; j < 7; j++) {
            const a = (2 * Math.PI * j) / 7;
            m.beam(
              "steel",
              b.point([x, y - h * 0.09, q + 0.005]),
              b.point([
                x + r * 0.93 * Math.cos(a),
                y - h * 0.09 + r * 0.93 * Math.sin(a),
                q + 0.005,
              ]),
              r * 0.29,
              0.006,
            );
          }
      },
      1,
    );
  }
}
