import type { Draft, Mesh, Skin, V } from "../mesh";
import {
  bell,
  loft,
  mix,
  pair,
  panel,
  prefix,
  smooth,
  type Frame,
  type Level,
  type Side,
} from "./frame";

/** The section curve runs from the front midline through +X to the back.
 * Its two cuts receive the legs at station 0 and arms at stations 480–640.
 * These stations are in the reference trunk coordinate of frame.y. */
const pit = 480,
  ridge = 640;
/** @param s - Side. @param u - Half-turn on the pelvis.
 * @param t - Reference station relative to the fork, negative on the leg.
 * @returns A continuous transition from pelvis to moving thigh. Both sides
 * share the central saddle equally at the seam. Laterally, the trochanter
 * follows the femur much sooner than the central soft tissue does. */
export function hipSkin(s: Side, u: number, t: number): Skin {
  const id = prefix(s) + "Thigh";
  const lateral = smooth(0, 0.54, Math.sin(Math.PI * u));
  const separated = smooth(0, -66, t);
  const load = smooth(134, -47, t) * mix(0.55, 1, mix(lateral, 1, separated));
  const cross = 0.5 * (1 - lateral) * (1 - separated);
  if (cross === 0 || load === 0) return pair("hips", id, load);
  const opposite = s === 1 ? "rightThigh" : "leftThigh";
  return [
    ["hips", 1 - load],
    [id, load * (1 - cross)],
    [opposite, load * cross],
  ];
}

/** @param t - Reference trunk station. @param u - Fraction of a half turn.
 * @param s - Side. @returns Skin weights, transferred laterally towards each
 * clavicle around the arm opening and towards the neck above it. */
function axialSkin(t: number, u: number, s: Side): Skin {
  if (t < 134) return hipSkin(s, u, t);
  if (t < 250) return pair("hips", "spine", smooth(134, 250, t));
  if (t < 432) return pair("spine", "chest", smooth(260, 432, t));
  const load =
    smooth(420, 596, t) * smooth(680, 638, t) * smooth(0.21, 0.94, Math.sin(u * Math.PI));
  return load > 0
    ? pair("chest", prefix(s) + "Shoulder", load)
    : pair("chest", "neck", smooth(680, 726, t));
}

/** @param r - Reference dimensions. @param u - Half-turn from sternum to spine.
 * @param t - Reference trunk station. @param extra - Radial garment allowance
 * in reference millimetres. @returns Local XYZ in reference mm, X outwards.
 *
 * Interpolate anterior, posterior and lateral radii independently. A wider
 * front arc makes the rib cage flatter than an ellipse. The lateral arc
 * remains almost vertical. All constants below are sculpture decisions in
 * millimetres for the 1760 mm figure. A positive Z displacement is anterior. */
export function trunkPoint(r: Frame, u: number, t: number, extra = 0): V {
  const { hip, waist, chest, neck, p } = r;
  const { fat: f, muscle: m, femininity: w } = p;
  const a = Math.PI * u,
    // Both panels meet at an exact zero. sin(pi) otherwise leaves two
    // independently shaded vertices on the posterior midline.
    sn = u === 1 ? 0 : Math.sin(a),
    cs = Math.cos(a);
  // Three envelopes overlap at the iliac crest, lower ribs and trapezius.
  // Keep the hip nearly vertical below +50 and narrow towards the waist near +240.
  const belt = smooth(48, 253, t),
    ribs = smooth(245, 507, t),
    slope = smooth(559, 680, t);
  const breadth = mix(mix(hip * (1.008 - 0.008 * smooth(0, 68, t)), waist, belt), chest, ribs);
  const front = mix(
    mix(92 + 42 * f, 85 + 89 * f + 10 * m, belt),
    105 + 38 * f + 17 * m + 9 * (p.chestSize - 0.5),
    ribs,
  );
  const rear = mix(
    mix(105 + 31 * f + 14 * m + 10 * w, 79 + 28 * f + 9 * m, belt),
    98 + 28 * f + 19 * m,
    ribs,
  );
  // Shoulders stay wide up to the acromion and then fall rapidly towards
  // the neck. The front of the neck recedes further than the back.
  const width = mix(breadth, neck, slope ** 3);
  const depth = mix(cs >= 0 ? front : rear, neck * 1.03, slope);
  const x = (width + extra) * sn * (1 + 0.074 * cs * cs);
  let z = (depth + extra) * cs * (1 + 0.18 * sn * sn) - 22 * slope;
  const frontMask = Math.max(0, cs),
    backMask = Math.max(0, -cs);
  // A shallow central saddle joins two leg loops. Close to the fork,
  // reduce sagittal extent towards the midline, preserving outer thigh mass.
  const centre = bell(sn / 0.32);
  z -= cs * centre * (1 - smooth(0, 72, t)) * (cs >= 0 ? 10 : 25);
  z -= backMask * bell((t - 61) / 73) * (10 + 9 * w) * (1 - centre * 0.51);
  // The abdomen projects considerably more than the lumbar region with
  // adiposity. Local relief is attenuated by tissue and by clothing.
  const detail = (1 - 0.79 * f) * (extra > 0 ? 0.23 : 1);
  const mid = bell(sn / 0.12);
  z += frontMask * (7 + 23 * f) * bell((t - 205) / 112);
  z +=
    frontMask *
    detail *
    (1 + 9 * m) *
    bell((sn - 0.29) / 0.23) *
    bell((t - 326) / 112) *
    (0.68 + 0.32 * Math.cos(((t - 326) * Math.PI) / 32));
  z -= frontMask * detail * mid * (4 * bell((t - 275) / 21) + 4 * m * bell((t - 370) / 127));
  // Paired pectoral contour, sternum and clavicles. The mound moves down
  // and becomes rounder along the frame blend. No explicit surface features.
  // Knit fabrics bridge the midline rather than following every hollow.
  const drape = p.top === "none" ? 0 : 0.08 + 0.12 * p.fit;
  const mound =
    bell((sn - 0.51) / (0.43 - 0.1 * w + drape)) *
    bell((t - (502 - 34 * w)) / (75 - 15 * w + 64 * drape));
  z += frontMask * mound * (8 + 16 * m + 8 * f + w * (30 + 32 * p.chestSize));
  z -= frontMask * mid * detail * (5 + 6 * m) * bell((t - 504) / 76);
  z += frontMask * detail * 6 * bell((t - 578 - 20 * sn) / 14);
  z += backMask * detail * (6 * mid - 9 * bell((sn - 0.62) / 0.28)) * bell((t - 479) / 116);
  // Gentle folds vary around the circumference, strongest in loose fabric
  // near the belt. Never change the fork or sleeve boundary topology.
  const fold =
    extra > 0
      ? (0.35 + p.fit) *
        (bell((t - 193) / 68) * Math.sin(t * 0.13 + 6 * cs) * 4.2 +
          bell((t - 353) / 145) * Math.sin(22 * cs + 0.014 * t) * 3)
      : 0;
  return [x + fold * sn, r.y(t), z + fold * cs];
}

/** @param r - Admitted proportions. @returns Added reference mm at the
 * chest and sleeve root. The dry-fit tank sits against the skin, shirting
 * adds 5–6 mm, fleece and lined jackets add 11–15 mm, and the bomber's
 * quilted shell adds 18 mm. Each cut has independent travel for fullness. */
export function topEase({ p }: Frame) {
  const cuts = {
    none: [0, 0],
    tank: [3, 4],
    tee: [6, 14],
    dressShirt: [5, 13],
    longSleeve: [11, 16],
    jacket: [15, 16],
    suit: [13, 12],
    bomber: [18, 19],
  } as const satisfies Record<typeof p.top, readonly [number, number]>;
  const [allowance, range] = cuts[p.top];
  return allowance + range * p.fit;
}
/** @param r - Admitted proportions. @returns Ease on the seat and thigh. */
export const legEase = ({ p }: Frame) =>
  p.bottom === "none" ? 0 : p.bottom === "briefs" ? 3 : 6 + 12 * p.fit;

/** @param r - Shape. @param s - Side. @param u - Half-turn fraction.
 * @param t - Trunk station. @param offset - Garment thickness.
 * @returns The shared point and skinning for torso, armhole and leg root. */
function seam(r: Frame, s: Side, u: number, t: number, offset: number): readonly [V, Skin] {
  // A sleeveless cut exposes more of the clavicle than a sleeve seam.
  // Warp the grid rather than dropping triangles along a diagonal boundary.
  const tank = r.p.top === "tank";
  const v = tank ? strap(u, smooth(460, 635, t)) : u;
  // Scooping the side lowers the armhole below the deltoid and keeps
  // the lower edge curved. Reduce amplitude away from its centre.
  const scoop = tank
    ? 38 * bell((u - 0.5) / 0.15) * bell((t - pit) / 75) * smooth(150, 112, Math.abs(t - pit))
    : 0;
  const h = t - neckline(r, v) * smooth(405, 680, t) - scoop;
  return [r.point(trunkPoint(r, v, h, offset), s), axialSkin(t, u, s)];
}

/** @param u - Half-turn across the torso. @param taper - Shoulder transition.
 * @returns A continuous angular chart. At full taper the front and back
 * panels occupy 64 percent of their original arcs. Their lost area goes
 * to the opening, preserving ordered samples even on a narrow frame. */
function strap(u: number, taper: number) {
  const edge = Math.min(u, 1 - u);
  const shift = 0.36 * taper * Math.min(edge, 2 * (0.5 - edge));
  return u + (u <= 0.5 ? -shift : shift);
}

/** @param r - Shape. @param u - Half-turn around the neck.
 * @returns Neckline drop in reference stations. Keep the back high while
 * opening the front on the tank. The smooth angular mask keeps the centre
 * tangent horizontal and leaves an unbroken clavicle for shoulder binding. */
function neckline(r: Frame, u: number) {
  const cut = {
    none: 0,
    jacket: 0,
    dressShirt: 0,
    suit: 0,
    bomber: 0,
    tee: 34,
    longSleeve: 29,
    tank: 114,
  }[r.p.top];
  return cut * (0.08 + Math.max(0, Math.cos(Math.PI * u)) ** (r.p.top === "tank" ? 3.2 : 5));
}

/** @param r - Shape. @param s - Side. @param turn - Arm angle measured
 * from front over the top of the shoulder and around to the armpit.
 * @returns Exact points on the four edges left open by the trunk grid. */
export function armhole(r: Frame, s: Side, turn: number): readonly [V, Skin] {
  // Shift by 1/8 turn so each of the four corners lies on a sampled ray.
  const q = ((turn + 0.125) % 1) * 4;
  const u = q < 1 ? 1 / 3 : q < 2 ? q / 3 : q < 3 ? 2 / 3 : (5 - q) / 3;
  const v = q < 1 ? q : q < 2 ? 1 : q < 3 ? 3 - q : 0;
  return seam(r, s, u, mix(pit, ridge, v), topEase(r));
}

/** @param r - Shape. @param s - Side. @param turn - Azimuth about a thigh.
 * @returns A shared pelvis half-loop plus the medial arc common to both legs. */
export function fork(r: Frame, s: Side, turn: number): V {
  const q = ((turn + 0.125) % 1) * 4;
  if (q <= 3) return r.point(trunkPoint(r, q / 3, 0, legEase(r)), s);
  const a = trunkPoint(r, 1, 0, legEase(r)),
    b = trunkPoint(r, 0, 0, legEase(r));
  // Both halves meet on the same midline parabola. Its centre descends
  // 26 mm towards the inseam, with the endpoints exactly on the trunk.
  return r.point([0, r.y(0) - 104 * (q - 3) * (4 - q), mix(a[2], b[2], q - 3)]);
}

/** @param r - Frame. @param m - Current stream. @param lod - Requested sampling.
 * @param rows - Ascending station / offset pairs. @param cut - Omit lateral
 * cells for the shoulder opening. A cell is never approximated by masking
 * a whole triangle across a cut. The opening is an exact grid boundary. */
function strip(
  r: Frame,
  m: Mesh,
  lod: Level,
  rows: readonly (readonly [number, number])[],
  cut = false,
) {
  const n = panel(lod);
  for (const s of [1, -1] as const) {
    for (const start of cut ? [0, 2] : [0]) {
      m.grid(
        cut ? n : 3 * n,
        rows.length - 1,
        (u, v) => {
          const row = rows[Math.round(v * (rows.length - 1))];
          if (!row) throw Error("Missing trunk station");
          return m.weld(...seam(r, s, cut ? (start + u) / 3 : u, row[0], row[1]));
        },
        false,
        s === -1,
      );
    }
  }
}

/** @param d - Owner of semantic inventory. @param r - Reference shape.
 * Build only the visible shell. Colour changes use separate streams whose
 * first and last rings coincide, including every joint weight. */
export function trunk(d: Draft, r: Frame) {
  const { p, point, y } = r;
  const lower = legEase(r),
    upper = topEase(r),
    tank = p.top === "tank";
  const belt = p.bottom !== "none",
    shirt = p.top !== "none";
  const base = belt ? "bottom" : "pelvis";
  const lowerKind = {
    none: "Pelvis",
    briefs: "Briefs",
    shorts: "Shorts",
    trousers: "Trousers",
    slacks: "Trousers",
    jeans: "Jeans",
  }[p.bottom];
  const seatEnd = belt ? 99 : 129;
  d.part(base, lowerKind, "body", point([0, y(66), 0]), belt ? "pants" : "skin", 2, (m, l) => {
    const ts = l === 0 ? [0, 12, 26, 48, 67, 84, seatEnd] : [0, 26, 58, seatEnd];
    strip(
      r,
      m,
      l,
      ts.map((t) => [t, lower]),
    );
  });
  if (belt)
    d.part("bottom.band", "Waistband", base, point([0, y(114), 0]), "pantsTrim", 2, (m, l) => {
      strip(r, m, l, [
        [99, lower],
        [102, lower + 2],
        [124, lower + 1],
        [129, lower - 1],
      ]);
    });
  const hem = tank ? 333 : 129;
  const rim = belt ? lower - 1 : 0;
  if (!shirt || tank) {
    d.part("abdomen", "Abdomen", "torso", point([0, y(249), 0]), "skin", 2, (m, l) => {
      const rows =
        l === 0 ? [145, 167, 193, 219, 242, 259, 273, 287, 306, 323] : [165, 218, 251, 282, 309];
      strip(r, m, l, [[129, rim], ...rows.map((t): [number, number] => [t, 0]), [333, 0]]);
    });
  }
  const torso = shirt ? "top" : "chest";
  const kind = shirt ? (p.top === "jacket" ? "Jacket" : "Shirt") : "Chest";
  const begin = shirt ? hem + 20 : 333;
  d.part(torso, kind, "torso", point([0, y(462), 0]), shirt ? "shirt" : "skin", 2, (m, l) => {
    const ts =
      l === 0
        ? [171, 191, 207, 224, 250, 285, 314, 342, 367, 388, 405, 421, 439, 460]
        : l === 1
          ? [180, 220, 265, 315, 367, 405, 439]
          : [190, 256, 367, 411];
    strip(
      r,
      m,
      l,
      [begin, ...ts.filter((t) => t > begin), pit].map((t) => [t, upper]),
    );
    const n = panel(l);
    strip(
      r,
      m,
      l,
      Array.from({ length: n + 1 }, (_, i) => [mix(pit, ridge, i / n), upper]),
      true,
    );
    // Taper onto the neckline only above the lateral opening.
    strip(r, m, l, [
      [ridge, upper],
      [651, upper],
      [661, upper * 0.8],
    ]);
  });
  if (shirt) {
    d.part("top.hem", "Hem", "top", point([0, y(hem + 10), 0]), "shirtTrim", 2, (m, l) => {
      strip(r, m, l, [
        [hem, tank ? 0 : rim],
        [hem + 3, upper + 1],
        [hem + 16, upper + 1],
        [hem + 20, upper],
      ]);
    });
    d.part("top.collar", "Collar", "top", point([0, y(670), 0]), "shirtTrim", 2, (m, l) => {
      strip(r, m, l, [
        [661, upper * 0.8],
        [664, upper * 0.8 + 3],
        [675, upper * 0.77 + 3],
        [680, 0],
      ]);
    });
    if (p.top === "jacket") zipper(d, r, upper, begin);
  }
  d.part("neck", "Neck", "torso", point([0, y(677), -22]), "skin", 2, (m, l) => {
    if (!shirt)
      strip(r, m, l, [
        [661, 0],
        [671, 0],
        [680, 0],
      ]);
    const n = 6 * panel(l);
    if (neckline(r, 0) > 0)
      for (const s of [1, -1] as const) {
        // The exposed upper chest fills the scoop up to the throat. Sample
        // the same angular chart so both sides of the binding move together.
        m.grid(
          n / 2,
          tank ? 4 : 2,
          (u, v) => {
            const q = tank ? strap(u, 1 - v) : u;
            const h = 680 - neckline(r, q) * (1 - v);
            return m.weld(point(trunkPoint(r, q, h), s), "chest");
          },
          false,
          s === -1,
        );
      }
    // The upper ring ends within the skull. Narrow the throat at mid-height
    // and bring it forwards under the jaw, keeping the skin flexible.
    loft(m, n, l === 2 ? [0, 0.38, 1] : [0, 0.14, 0.32, 0.52, 0.72, 1], (u, t) => {
      if (t === 0) {
        const s = u <= 0.5 ? 1 : -1;
        return m.weld(point(trunkPoint(r, s === 1 ? 2 * u : 2 * (1 - u), 680), s), "chest");
      }
      const a = 2 * Math.PI * u;
      // Narrow only the buried end so the largest neck cannot protrude
      // through the smallest skull when the head tips forwards.
      const radius =
        r.neck * (1 - 0.13 * Math.sin(Math.PI * t) + 0.075 * t) * (1 - 0.34 * smooth(0.7, 1, t));
      const cs = Math.cos(a),
        sn = Math.sin(a);
      const pos: V = [
        radius * sn * (1 + 0.074 * cs * cs),
        mix(y(680), r.chin + 94, t),
        mix(-22, -12, t) + 1.03 * radius * cs * (1 + 0.18 * sn * sn),
      ];
      const skin =
        t < 0.5
          ? pair("chest", "neck", smooth(0, 0.39, t))
          : pair("neck", "head", smooth(0.51, 1, t));
      return m.weld(point(pos), skin);
    });
  });
}

/** @param d - Inventory. @param r - Frame. @param extra - Ease in mm.
 * @param start - Lower station. A narrow centre tape follows the actual
 * profile and a separate metal pull rests below the collar. */
function zipper(d: Draft, r: Frame, extra: number, start: number) {
  const centre = (t: number, offset: number): V => {
    const [, y, z] = trunkPoint(r, 0, t, extra);
    return r.point([0, y, z + offset]);
  };
  d.part("top.zip", "Zipper", "top", centre(390, 4), "zip", 2, (m, l) => {
    const n = panel(l);
    // Follow precisely the polygonal centreline, including the chest and
    // shoulders. An inset at the hem leaves space for the pull stop.
    const ts =
      l === 0
        ? [171, 191, 207, 224, 250, 285, 314, 342, 367, 388, 405, 421, 439, 460]
        : l === 1
          ? [180, 220, 265, 315, 367, 405, 439]
          : [190, 256, 367, 411];
    const rows = [start, ...ts, ...Array.from({ length: n + 1 }, (_, i) => mix(pit, ridge, i / n))];
    m.grid(2, rows.length - 1, (u, v) => {
      const t = rows[Math.round(v * (rows.length - 1))] ?? start;
      const [, y, z] = trunkPoint(r, 0, t, extra);
      return m.vertex(r.point([(u - 0.5) * 8, y, z + (u === 0.5 ? 4 : 2)]), axialSkin(t, 0, 1));
    });
  });
  d.part("top.zip.pull", "PullTab", "top.zip", centre(610, 7), "zip", 1, (m) => {
    m.ellipsoid(centre(610, 7), r.point([5, 14, 5]), 8, 5, "chest");
  });
}
