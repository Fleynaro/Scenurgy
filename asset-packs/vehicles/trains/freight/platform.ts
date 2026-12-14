import type { Car, Paint, Pen, V } from "../mesh";
import { beam, endName, flank, sides } from "./stock";

/** @param t - Wagon. @param id - Cargo occurrence. @param floor - Support Y.
 * @param z - Station. @param w - Outer width. @param h - Height.
 * @param l - Length along the track. The solid packing case takes a smaller
 * footprint than its framing. Boards stay within the allocated dimensions,
 * allowing rows to be stacked directly on one another or placed inside a van. */
export function crate(
  t: Car,
  id: string,
  floor: number,
  z: number,
  w: number,
  h: number,
  l: number,
) {
  const y = floor + h / 2,
    at: V = [0, y, z],
    thick = Math.min(0.084, 0.17 * h);
  t.add(id, "Crate", at, ["wood", "bark"], (m) => {
    if (m.level === 2) {
      m.box("wood", at, [w, h, l]);
      return;
    }
    // Set the lid below paired runners. Coplanar cap faces would fight at
    // grazing angles. Only the perimeter bears on the next crate up.
    m.box("wood", at, [w - 0.069, h - thick, l - 0.077]);
    for (const s of sides) {
      for (const e of sides) {
        m.box("bark", [s * (w / 2 - 0.032), y + (e * (h - thick)) / 2, z], [0.064, thick, l]);
        m.box(
          "bark",
          [s * (w / 2 - 0.032), y, z + e * (l / 2 - thick / 2)],
          [0.06, h - thick * 2, thick],
        );
        m.box(
          "bark",
          [0, y + (s * (h - thick)) / 2, z + (e * (l - thick)) / 2],
          [w - 0.128, thick, thick],
        );
      }
    }
  });
  t.proxy(id, at, [w, h, l]);
  for (const s of sides) {
    const x = s * (w / 2 - 0.015);
    beam(
      t,
      id + "." + flank(s),
      "Brace",
      "wood",
      [x, floor + thick, z - l / 2 + thick],
      [x, floor + h - thick, z + l / 2 - thick],
      0.029,
      0.052,
    );
  }
}

/** @param t - Platform. @param floor - Deck contact. @param height - End rise.
 * @param length - Clear space between inside faces. End walls also support
 * the inclined truss web on a centre-beam load. */
function bulkheads(t: Car, floor: number, height: number, length: number) {
  const w = t.d.width - 0.177;
  for (const e of sides) {
    const z = e * (length / 2 + 0.047),
      id = "body." + endName(e);
    const at: V = [0, floor + height / 2, z],
      size: V = [w, height, 0.094];
    t.box(id, "Bulkhead", "body", at, size);
    t.proxy(id, at, size);
    for (let j = -2; j <= 2; j++)
      t.box(
        id + ".rib" + String(j + 2),
        "Rib",
        "frame",
        [j * w * 0.233, floor + height / 2, z + e * 0.077],
        [0.084, height, 0.078],
        1,
      );
    t.box(id + ".cap", "Rail", "gear", [0, floor + height - 0.054, z], [w + 0.049, 0.108, 0.21]);
  }
}

/** @param t - Flatbed. @param floor - Beam root. @param height - Web height.
 * @param length - Between bulkheads. @param n - Repeated truss spans.
 * Each inclined web runs between adjacent uprights. The bundles
 * leave an actual 270 mm gap along their centreline for this structure. */
function spine(t: Car, floor: number, height: number, length: number, n: number) {
  const pitch = length / n;
  t.box("body.spine", "Frame", "body", [0, floor + height - 0.084, 0], [0.245, 0.168, length]);
  t.proxy("body.spine", [0, floor + height / 2, 0], [0.229, height, length]);
  for (let i = 0; i < n; i++) {
    const z = (i - n / 2) * pitch;
    if (i > 0)
      t.box(
        "body.spine.post" + String(i),
        "Post",
        "body",
        [0, floor + height / 2, z],
        [0.128, height, 0.105],
      );
    beam(
      t,
      "body.spine.web" + String(i),
      "Brace",
      "body",
      [0, floor + 0.075, z],
      [0, floor + height - 0.115, z + pitch],
      0.102,
      0.122,
      2,
    );
  }
}

/** @param t - Work order. @param id - Coil occurrence. @param floor - Sleeper contact.
 * @param z - Centre station. @param pitch - Available cargo bay length.
 * A transverse open cylinder with two annular cut faces and an inner wall.
 * The bore remains an actual optical opening. Axial straps share the steel
 * shell's angular subdivisions so chords at coarse levels never cross it. */
function coil(t: Car, id: string, floor: number, z: number, pitch: number) {
  const { p, d } = t,
    x = d.width * 0.359,
    r = Math.min(d.height * 0.413, pitch * 0.413, d.width * 0.377);
  const bore = (r * p.coilBore) / 100,
    y = floor + 0.132 + r,
    at: V = [0, y, z];
  /** @param m - Requested resolution. @returns Sides divisible by four
   * to retain the lowest point and the longitudinal extremes. */
  const divisions = (m: Pen) => (m.level === 0 ? 32 : m.level === 1 ? 16 : 8);
  /** @param dx - Axial station. @param a - Radians from upward vertical.
   * @param radius - Radius. @returns Shared corner of the annulus. */
  const v = (dx: number, a: number, radius: number): V => [
    dx,
    y + radius * Math.cos(a),
    z + radius * Math.sin(a),
  ];
  /** @param point - Sample on outer wall. @returns Radial normal. */
  const radial = ([, u, q]: V): V => [0, u - y, q - z];
  t.add(id, "Coil", at, ["steel", "gear", "gunmetal"], (m) => {
    const n = divisions(m);
    for (let j = 0; j < n; j++) {
      const a = (2 * Math.PI * j) / n,
        b = (2 * Math.PI * (j + 1)) / n,
        mid = (a + b) / 2;
      const c = Math.cos(mid),
        s = Math.sin(mid);
      m.face("steel", [0, c, s], v(-x, a, r), v(x, a, r), v(x, b, r), v(-x, b, r), radial);
      m.face("gunmetal", [0, -c, -s], v(-x, a, bore), v(x, a, bore), v(x, b, bore), v(-x, b, bore));
      for (const e of sides) {
        const u = e * x;
        m.face("gear", [e, 0, 0], v(u, a, r), v(u, b, r), v(u, b, bore), v(u, a, bore));
        // Two fine concentric highlights suggest the exposed sheet edges.
        if (!m.level)
          for (const k of [0.71, 0.913]) {
            const q = u + e * 0.004;
            m.face(
              "steel",
              [e, 0, 0],
              v(q, a, r * k),
              v(q, b, r * k),
              v(q, b, r * (k - 0.018)),
              v(q, a, r * (k - 0.018)),
            );
          }
      }
    }
  });
  t.proxy(id, at, [2 * x, 2 * r, 2 * r]);
  for (const e of sides) {
    const u = e * 0.673 * x;
    t.add(
      id + "." + flank(e),
      "Strap",
      [u, y, z],
      ["strap"],
      (m) => {
        const n = divisions(m);
        for (let i = 0; i < n; i++) {
          const a = (2 * Math.PI * i) / n,
            b = (2 * Math.PI * (i + 1)) / n,
            h = r + 0.012;
          m.face(
            "strap",
            [0, Math.cos((a + b) / 2), Math.sin((a + b) / 2)],
            v(u - 0.037, a, h),
            v(u + 0.037, a, h),
            v(u + 0.037, b, h),
            v(u - 0.037, b, h),
            radial,
          );
        }
      },
      1,
    );
    // The inner upper edge of each sleeper touches the roll at exactly
    // ±45° from nadir. Every sample count contains both contact points.
    const depth = 0.18 * r,
      offset = Math.SQRT1_2 * r + depth / 2;
    const h = y - floor - Math.sqrt(r * r - (offset - depth / 2) ** 2);
    t.box(
      id + "." + endName(e),
      "Bolster",
      "wood",
      [0, floor + h / 2, z + e * offset],
      [2 * x + 0.211, h, depth],
    );
  }
}

/** @param t - Wagon. @param id - Lumber occurrence. @param floor - Stack base.
 * @param z - Bay centre. @param w - Overall width. @param h - Course height.
 * @param l - Bundle length. @param split - Reserve a central truss corridor.
 * Repeated plank seams remain a surface detail of one bound bundle. */
function boards(
  t: Car,
  id: string,
  floor: number,
  z: number,
  w: number,
  h: number,
  l: number,
  split: boolean,
) {
  const span = split ? (w - 0.27) / 2 : w;
  for (const s of split ? sides : [0]) {
    const key = split ? id + flank(s) : id,
      x = (s * (w - span)) / 2,
      at: V = [x, floor + h / 2, z];
    t.add(key, "Timber", at, ["wood", "bark"], (m) => {
      m.box("wood", at, [span, h, l]);
      if (m.level < 2) {
        // Thin recesses separate the top boards and split the visible ends.
        for (const e of sides)
          for (let i = 1; i <= 3; i++) {
            m.box("bark", [x + (e * span) / 2, floor + (h * i) / 4, z], [0.006, 0.012, l - 0.006]);
            if (!m.level && e > 0)
              m.box("bark", [x + span * (i / 4 - 0.5), floor + h, z], [0.011, 0.006, l - 0.009]);
          }
      }
    });
    t.proxy(key, at, [span, h, l]);
  }
}

/** @param t - Assigned flat wagon. @param floor - Deck contact in car axes.
 * Partition the usable length first. Every load type fits its own bay, so
 * changing the count or enabling end stops cannot move a neighbouring car. */
export function loadFlat(t: Car, floor: number) {
  const { p, d } = t,
    split = p.flatLoad === "centerbeam",
    ends = split || p.flatBulkheads;
  const length = d.length - (ends ? 0.462 : 0.179),
    height = d.height - 0.125;
  // Four independent corner eyes secure even a bare platform. The 76 mm
  // transverse envelope clears a fully raised stop and the nearest socket.
  for (const s of sides)
    for (const e of sides) {
      const x = s * (d.width / 2 - 0.046),
        z = e * (d.length / 2 - 0.183);
      t.add(
        "body.floor.eye" + flank(s) + endName(e),
        "Latch",
        [x, floor + 0.044, z],
        ["gear", "steel"],
        (m) => {
          if (!m.level) {
            m.rod("steel", [x, floor + 0.068, z - 0.048], [x, floor + 0.068, z + 0.048], 0.014, 8);
            for (const k of sides)
              m.box("gear", [x, floor + 0.039, z + k * 0.048], [0.045, 0.079, 0.031]);
          } else m.box("gear", [x, floor + 0.036, z], [0.042, 0.072, 0.119]);
          m.box("gear", [x, floor + 0.011, z], [0.076, 0.022, 0.153]);
        },
        1,
      );
    }
  if (ends) bulkheads(t, floor, height, length);
  if (p.flatLoad === "empty") return;
  if (split) spine(t, floor, height, length, p.flatBays);
  const pitch = (length - 0.182) / p.flatBays,
    w = d.width - 0.31,
    h = (height * p.flatHeight) / 100;
  for (let i = 0; i < p.flatBays; i++) {
    const z = (i + 0.5 - p.flatBays / 2) * pitch,
      id = "body.load" + String(i),
      l = pitch - 0.069;
    if (p.flatLoad === "coils") {
      coil(t, id, floor, z, pitch);
      continue;
    }
    const layer = h / p.flatLayers;
    for (let j = 0; j < p.flatLayers; j++) {
      const key = id + "tier" + String(j),
        base = floor + j * layer;
      if (p.flatLoad === "crates") crate(t, key, base, z, w, layer, l);
      else boards(t, key, base, z, w, layer, l, split);
    }
    for (let j = 0; j < p.flatStraps; j++) {
      const q = z + l * ((j + 0.5) / p.flatStraps - 0.5);
      t.add(
        id + "strap" + String(j),
        "Strap",
        [0, floor + h, q],
        ["strap", "gear"],
        (m) => {
          for (const s of sides) {
            m.box("strap", [s * (w / 2 + 0.009), floor + h / 2, q], [0.018, h, 0.069]);
            if (!m.level)
              m.box("gear", [s * (w / 2 + 0.021), floor + 0.127, q], [0.035, 0.105, 0.108]);
            if (split)
              m.box(
                "strap",
                [(s * (w + 0.264)) / 4, floor + h + 0.008, q],
                [(w - 0.264) / 2, 0.016, 0.069],
              );
          }
          if (!split) m.box("strap", [0, floor + h + 0.008, q], [w + 0.036, 0.016, 0.069]);
        },
        1,
      );
    }
  }
}

/** @param t - Log wagon. @param id - Individually addressed round.
 * @param x - Transverse centre. @param y - Height. @param r - Radius.
 * @param phase - Stable integer for staggered end cuts.
 * Bark and cut timber occupy distinct slots. Pipes have a full through-bore,
 * which uses the same angular vertices on its inner and outer return faces. */
function roundStock(t: Car, id: string, x: number, y: number, r: number, phase: number) {
  const { p, d } = t,
    pipe = p.logLoad === "pipes";
  // Even the shortest cut passes the outermost bolster (490 mm from the end).
  const rear = -d.length / 2 + 0.074 + 0.003 * p.logStagger * Math.sin(phase * 17) ** 2,
    front = d.length / 2 - 0.074 - 0.003 * p.logStagger * Math.cos(phase * 31) ** 2;
  const paint: Paint = pipe ? "steel" : "bark";
  t.add(
    id,
    pipe ? "Pipe" : "Log",
    [x, y, (front + rear) / 2],
    pipe ? ["steel", "gunmetal"] : ["bark", "wood"],
    (m) => {
      // Pin every multiple of 60° for the six possible neighbours, plus
      // 90° and 270° for the tie and supporting bolster. A regular octagon
      // would open a gap at the diagonal tangencies when changing levels.
      const n = m.level === 0 ? 24 : m.level === 1 ? 12 : 8;
      /** @param j - Angular station. @returns Radians at a pinned contact or refinement. */
      const angle = (j: number) =>
        m.level < 2
          ? (2 * Math.PI * j) / n
          : ((Math.floor(j / 4) * 6 + (j % 4 === 0 ? 0 : (j % 4) + 1)) * Math.PI) / 6;
      /** @param a - Angle measured from +X. @param z - End of stock.
       * @param k - Relative radius. @returns Section corner in car metres. */
      const v = (a: number, z: number, k = 1): V => [
        x + k * r * Math.cos(a),
        y + k * r * Math.sin(a),
        z,
      ];
      for (let i = 0; i < n; i++) {
        const a = angle(i),
          b = angle(i + 1),
          c = Math.cos((a + b) / 2),
          s = Math.sin((a + b) / 2);
        m.face(paint, [c, s, 0], v(a, rear), v(b, rear), v(b, front), v(a, front), ([u, h]) => [
          u - x,
          h - y,
          0,
        ]);
        if (pipe)
          m.face(
            "gunmetal",
            [-c, -s, 0],
            v(a, rear, 0.837),
            v(a, front, 0.837),
            v(b, front, 0.837),
            v(b, rear, 0.837),
          );
        for (const e of sides) {
          const z = e < 0 ? rear : front;
          if (pipe) m.face("steel", [0, 0, e], v(a, z), v(b, z), v(b, z, 0.837), v(a, z, 0.837));
          else {
            m.face("wood", [0, 0, e], [x, y, z], v(a, z), v(b, z));
            if (!m.level) {
              const q = z + e * 0.002;
              m.face("bark", [0, 0, e], v(a, q, 0.94), v(b, q, 0.94), v(b, q), v(a, q));
            }
          }
        }
      }
    },
  );
}

/** @param t - Stanchion wagon. @param floor - Deck contact.
 * In a staggered stack adjacent centres are separated horizontally by r
 * and vertically by sqrt(3)r. Minimise over the two limiting dimensions
 * before placing any log. This preserves circular sections and bottom contact
 * even for six courses on a narrow car. */
export function logRack(t: Car, floor: number) {
  const { p, d } = t,
    n = p.logCount,
    rows = p.logRows,
    loaded = p.logLoad !== "empty";
  const top = floor + 0.122,
    height = ((d.height - 0.264) * p.logStakeHeight) / 100;
  const units = 2 + Math.sqrt(3) * (rows - 1),
    r = Math.min((d.width - 0.441) / (2 * n), height / units);
  const outer = loaded ? n * r : (d.width - 0.441) / 2;
  for (let j = 0; j < p.logBunks; j++) {
    const z = (d.length - 0.98) * (j / (p.logBunks - 1) - 0.5),
      id = "body.bunk" + String(j);
    t.box(id, "Bolster", "gear", [0, (floor + top) / 2, z], [d.width - 0.131, top - floor, 0.176]);
    for (const s of sides) {
      const key = id + "." + flank(s),
        x = s * (outer + 0.054),
        at: V = [x, top + height / 2, z],
        size: V = [0.108, height, 0.119];
      t.box(key, "Stake", "body", at, size);
      t.proxy(key, at, size);
      t.box(
        key + ".tip",
        "Marking",
        "accent",
        [x, top + height - 0.065, z],
        [0.117, 0.121, 0.128],
        1,
      );
      beam(
        t,
        key + ".foot",
        "Brace",
        "frame",
        [s * (outer + 0.145), top, z],
        [x, top + 0.252, z],
        0.087,
        0.084,
        1,
      );
    }
    if (loaded && p.logTies) {
      // Each strap lands on a stake at log-top height. If the upper course
      // has one fewer log, incline the final links into the adjacent gaps.
      const across = (n - 1 - ((rows - 1) % 2)) * r,
        cap = top + r * units;
      const key = id + ".tie";
      t.box(key, "Strap", "strap", [0, cap + 0.009, z], [2 * across, 0.018, 0.059], 1);
      for (const s of sides)
        beam(
          t,
          key + "." + flank(s),
          "Strap",
          "strap",
          [s * across, cap + 0.009, z],
          [s * (outer + 0.013), cap - r * 0.384, z],
          0.059,
          0.018,
        );
    }
  }
  if (!loaded) return;
  t.proxy("body", [0, top + (units * r) / 2, 0], [2 * outer, units * r, d.length - 0.148]);
  for (let j = 0; j < rows; j++) {
    const width = n - (j % 2);
    for (let i = 0; i < width; i++)
      roundStock(
        t,
        "body.row" + String(j) + "log" + String(i),
        (2 * i + 1 - width) * r,
        top + r * (1 + Math.sqrt(3) * j),
        r,
        d.index + p.serial + j * 11 + i,
      );
  }
}
