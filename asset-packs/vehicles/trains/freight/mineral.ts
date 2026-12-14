import type { Car, V } from "../mesh";
import { beam, endLadder, endName, flank, plate, roof, sides } from "./stock";

/** @param t - Open mineral wagon. @param y - Start of straight sidewalls.
 * @param h - Straight wall height. @param x - Clear half-width.
 * @param z - Clear half-length. Material fills the entire rectangular opening
 * even when the heap has several peaks. Edge pins keep contact with the four
 * inside wall planes. Interior roughness uses a continuous seeded height field
 * so a vertex shared between resolutions never changes its elevation. */
function heap(t: Car, y: number, h: number, x: number, z: number) {
  const { p } = t,
    paint = p.binLoad === "coal" ? "coal" : "bulk",
    count = p.binHeaps;
  // Allow up to 180 mm of crown above the rim. Limiting the rise by one
  // fifth of the pile pitch avoids a row of implausibly narrow spires.
  const base = y + (0.94 * h * p.binFill) / 100;
  const crown = Math.min(0.37, (0.4 * z) / count, y + h + 0.18 - base, base - y);
  const at: V = [0, base, 0];
  t.add("body.heap", "Aggregate", at, [paint], (m) => {
    const nx = m.level === 0 ? 14 : m.level === 1 ? 6 : 2,
      nz = count * (m.level === 0 ? 14 : m.level === 1 ? 6 : 2);
    /** @param i - Lateral sample. @param j - Longitudinal sample.
     * @returns An upper boundary point. The power of two suppresses seams
     * between loading peaks. Random-looking terms stay within ±12%. */
    function v(i: number, j: number): V {
      const u = (2 * i) / nx - 1,
        r = j / nz;
      const peak = Math.sin(Math.PI * count * r) ** 2;
      const noise = Math.cos(58 * u + 199 * r + p.serial) * Math.sin(243 * r - 73 * u);
      const rise =
        (1 - u * u) *
        (1 - (2 * r - 1) ** 12) *
        (0.43 + 0.45 * peak + 0.0012 * p.binRoughness * noise);
      return [x * u, base + crown * rise, z * (2 * r - 1)];
    }
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < nx; i++) {
        // Explicit triangles retain the irregular surface normals of loose
        // aggregate instead of smoothing across a non-planar rectangular cell.
        const a = v(i, j),
          b = v(i + 1, j + 1);
        m.face(paint, [0, 1, 0], a, v(i + 1, j), b);
        m.face(paint, [0, 1, 0], a, b, v(i, j + 1));
      }
  });
  // The lower bound of this proxy follows the straight section. The chutes
  // provide collision separately beneath it on a hopper.
  t.proxy("body.heap", [0, (y + base + crown) / 2, 0], [2 * x, base + crown - y, 2 * z]);
}

/** @param t - Hopper. @param floor - Loading deck.
 * @param y - Transition to straight sides. @param x - Clear half-width.
 * @param z - Clear half-length. The outlets sit on individual sliding gate
 * plates. Each funnel is an open rectangular frustum, drawn inside and out.
 * Uniform bay spacing makes neighbouring funnels share their entire top edge. */
function chutes(t: Car, floor: number, y: number, x: number, z: number) {
  const n = t.p.hopperGates,
    pitch = (2 * z) / n;
  for (let i = 0; i < n; i++) {
    const q = (i + 0.5 - n / 2) * pitch,
      id = "body.chute" + String(i),
      bottom = floor + 0.12;
    const dx = x * 0.46,
      dz = pitch * 0.21,
      at: V = [0, (bottom + y) / 2, q];
    /** @param s - Side. @param e - End. @param top - Wide or narrow ring.
     * @param lining - Inner return thickness at the throat. Tapering to
     * zero at the lip keeps neighbouring funnel mouths coincident without
     * duplicating opposite faces on the exact same plane.
     * @returns A shared corner of two adjoining trapezoids. */
    const v = (s: number, e: number, top: boolean, lining = 0): V => [
      s * (top ? x : dx - lining),
      top ? y : bottom,
      q + e * (top ? pitch / 2 : dz - lining),
    ];
    t.add(id, "Chute", at, ["body", "gear"], (m) => {
      for (const s of sides) {
        const a = v(s, -1, true),
          b = v(s, 1, true),
          c = v(s, 1, false),
          d = v(s, -1, false);
        m.face("body", [s, 0, 0], a, b, c, d);
        m.face("gear", [-s, 0, 0], a, b, v(s, 1, false, 0.026), v(s, -1, false, 0.026));
        const u = v(-1, s, true),
          w = v(1, s, true),
          j = v(1, s, false),
          k = v(-1, s, false);
        m.face("body", [0, 0, s], u, w, j, k);
        m.face("gear", [0, 0, -s], u, w, v(1, s, false, 0.026), v(-1, s, false, 0.026));
      }
    });
    t.proxy(id, [0, (floor + y) / 2, q], [2 * x, y - floor, pitch]);
    t.box(
      id + ".gate",
      "Gate",
      "gunmetal",
      [0, floor + 0.06, q],
      [2 * dx + 0.21, 0.12, 2 * dz + 0.14],
    );
    for (const s of sides) {
      // The pull rod terminates in a square handle aligned with the sill.
      t.add(
        id + ".gate." + flank(s),
        "Handle",
        [(s * (x + dx)) / 2, floor + 0.077, q],
        ["steel", "accent"],
        (m) => {
          m.rod("steel", [s * dx, floor + 0.077, q], [s * x, floor + 0.077, q], 0.031, 8);
          m.box("accent", [s * x, floor + 0.077, q], [0.065, 0.094, 0.354]);
        },
        1,
      );
      beam(
        t,
        id + ".web" + flank(s),
        "Brace",
        "frame",
        [s * dx, bottom, q],
        [s * x, y, q],
        0.076,
        0.049,
      );
    }
  }
}

/** @param t - Covered hopper. @param y - Top rim.
 * @param x - Half-width across side sheets. @param z - Half-length.
 * Narrow roof battens leave the centreline free for gasketed filling ports. */
function cover(t: Car, y: number, x: number, z: number) {
  roof(t, "body.roof", x + 0.05, 0, 2 * z, y, 0.141, 0);
  const n = t.p.hopperHatches,
    pitch = (2 * z) / n;
  for (let i = 0; i < n; i++) {
    const q = pitch * (i + 0.5 - n / 2),
      id = "body.roof.hatch" + String(i),
      l = Math.min(1.57, pitch * 0.79);
    t.add(id, "Hatch", [0, y + 0.171, q], ["rubber", "steel"], (m) => {
      m.box("rubber", [0, y + 0.139, q], [0.58, 0.07, l]);
      m.box("steel", [0, y + 0.194, q], [0.65, 0.042, l + 0.045]);
    });
    for (const s of sides)
      t.box(
        id + "." + flank(s),
        "Latch",
        "frame",
        [s * 0.294, y + 0.2, q],
        [0.109, 0.071, 0.21],
        1,
      );
  }
  for (const s of sides) {
    const id = "body.roof." + flank(s);
    t.add(
      id,
      "Walkway",
      [s * 0.71 * x, y + 0.118, 0],
      ["gear", "steel"],
      (m) => {
        m.box("gear", [s * 0.71 * x, y + 0.118, 0], [0.292, 0.062, 2 * z]);
        if (!m.level)
          for (const u of [-1, 0, 1])
            m.box("steel", [s * 0.71 * x + 0.088 * u, y + 0.15, 0], [0.026, 0.012, 2 * z]);
      },
      1,
    );
    for (let i = 0; i <= n; i++)
      t.box(
        id + ".shoe" + String(i),
        "Support",
        "gear",
        [s * 0.71 * x, y + 0.069, 1.91 * z * (i / n - 0.5)],
        [0.229, 0.083, 0.09],
        1,
      );
  }
}

/** @param t - Gondola or hopper. @param floor - Upper floor datum.
 * The same straight tub accepts either a solid floor or several deep hoppers.
 * The floor already seals a gondola. Empty hoppers expose the real four-sided
 * funnels and gates. A covered car has no externally visible aggregate. */
export function bin(t: Car, floor: number) {
  const { p, d } = t,
    hopper = d.kind === "hopper",
    covered = hopper && p.hopperCovered;
  // Leave room above for hatch latches or a heaped open load, outside for
  // stiffeners and along the ends for ladder brackets.
  const full = ((d.height - 0.32) * p.binHeight) / 100,
    drop = hopper ? (full * p.hopperSlope) / 100 : 0;
  const y = floor + drop,
    h = full - drop,
    top = y + h,
    x = d.width / 2 - 0.138,
    z = d.length / 2 - 0.257;
  const mid = y + h / 2;
  if (hopper) chutes(t, floor, y, x, z);
  if (covered) cover(t, top, x + 0.047, z + 0.047);
  else if (p.binLoad !== "empty") heap(t, y, h, x, z);
  for (const e of sides) {
    const id = "body." + endName(e),
      at: V = [0, mid, e * (z + 0.026)],
      size: V = [2 * x + 0.104, h, 0.052];
    t.box(id, "Panel", "body", at, size);
    t.proxy(id, at, size);
    t.box(
      id + ".rail",
      "Rail",
      "frame",
      [0, top - 0.043, e * (z + 0.056)],
      [2 * x + 0.241, 0.086, 0.116],
    );
    for (let i = 1; i <= 3; i++)
      t.box(
        id + ".rib" + String(i),
        "Rib",
        "body",
        [0, y + (h * i) / 4, e * (z + 0.078)],
        [x * 1.94, 0.064, 0.06],
        1,
      );
    for (const s of sides) {
      const xPost = s * (x - 0.052);
      t.box(
        id + "." + flank(s),
        "Post",
        "gear",
        [xPost, (floor + top) / 2, e * (z + 0.077)],
        [0.107, full, 0.102],
      );
      if (hopper)
        beam(
          t,
          id + ".knee" + flank(s),
          "Brace",
          "gear",
          [xPost, floor + 0.044, e * (z + 0.079)],
          [xPost, y + 0.077, e * (z - 0.49)],
          0.059,
          0.06,
        );
    }
    if (e < 0) endLadder(t, id + ".ladder", -x * 0.48, -z - 0.053, floor, top);
  }
  for (const s of sides) {
    const id = "body." + flank(s),
      at: V = [s * (x + 0.026), mid, 0],
      size: V = [0.052, h, 2 * z];
    t.box(id, "Panel", "body", at, size);
    t.proxy(id, at, size);
    for (const e of sides) {
      const bottom = e < 0;
      t.box(
        id + (bottom ? ".lower" : ".upper"),
        "Rail",
        "frame",
        [s * (x + 0.059), mid + e * (h / 2 - 0.043), 0],
        [0.123, 0.086, 2 * z + 0.01],
      );
      if (p.binBraces)
        beam(
          t,
          id + ".brace" + endName(e),
          "Brace",
          "body",
          [s * (x + 0.081), y + 0.065, e * (z - 0.069)],
          [s * (x + 0.081), top - 0.065, e * (z - (2 * z) / p.binPosts)],
          0.047,
          0.088,
        );
    }
    // The first bay can contain a diagonal brace. The second is clear
    // even on the four-post minimum and leaves the gate handles accessible.
    const pitch = (2 * (z - 0.059)) / p.binPosts;
    plate(t, id + ".plate", s, x + 0.052, mid, -z + 0.059 + 1.5 * pitch, pitch - 0.14);
    for (let i = 0; i <= p.binPosts; i++) {
      const q = ((2 * i) / p.binPosts - 1) * (z - 0.059);
      t.add(
        id + ".rib" + String(i),
        "Rib",
        [s * (x + 0.082), mid, q],
        ["body"],
        (m) => {
          m.box("body", [s * (x + 0.082), mid, q], [0.062, h - 0.144, 0.067]);
          if (!m.level) m.box("body", [s * (x + 0.112), mid, q], [0.021, h - 0.153, 0.122]);
        },
        i % 2 === 0 ? 2 : 1,
      );
    }
  }
}
