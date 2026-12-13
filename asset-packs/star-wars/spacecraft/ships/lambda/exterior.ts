import type { Vec3 } from "@scenurgy/contracts";
import {
  type Drawing,
  type Metal,
  up,
  across,
  front,
  mul,
  hand,
  sides,
  mid,
  floor,
  throat,
  ceiling,
  sill,
  add,
  lerp,
} from "./surfaces";

/** @param s - Surface stream. @param n - Outside. @param a - First corner.
 * @param b - Next corner. @param c - Opposite corner. @param e - Final corner.
 * Duplicate winding only on a structural skin, never on the glazing. */
function leaf(s: Metal, n: Vec3, a: Vec3, b: Vec3, c: Vec3, e: Vec3) {
  s.sheet(n, a, b, c, e);
  s.sheet(mul(n, -1), a, b, c, e);
}
/** @param z - Fore station. @param height - Top of the centre strip.
 * @param flat - Half-width to the start of the shoulder fillet.
 * @param side - Maximum half-width. @param radius - Drop at the tangent.
 * @param retreat - Longitudinal return of a corner towards the side window.
 * @returns Common transverse section for both metal and windscreen. Each
 * shared rim is evaluated once per resolution, so LOD never introduces cracks. */
function section(
  z: number,
  height: number,
  flat: number,
  side: number,
  radius: number,
  retreat = 0,
) {
  const crown = (k: number): Vec3 => [flat * k, height, z];
  const flank = (k: number): Vec3 => [side * k, height - radius, z - retreat];
  const point = (k: number, u: number): Vec3 => {
    if (u === 0) return crown(k);
    if (u === 1) return flank(k);
    const phi = (u * Math.PI) / 2,
      q = 1 - Math.cos(phi);
    return [k * (flat + (side - flat) * Math.sin(phi)), height - radius * q, z - retreat * q];
  };
  return { point, crown, flank, z, height, flat };
}
type Section = ReturnType<typeof section>;
/** @param s - Writer. @param a - Rear ring. @param b - Forward ring.
 * @param glazed - Avoid redundant transparent faces. The shell rolls across
 * the same corner as the glass: no thick diagonal white wedge between panes. */
function band(s: Metal, a: Section, b: Section, glazed = false) {
  const join = (n: Vec3, v: Vec3, w: Vec3, x: Vec3, y: Vec3) => {
    if (glazed) s.sheet(n, v, w, x, y);
    else leaf(s, n, v, w, x, y);
  };
  join(up, a.crown(-1), a.crown(1), b.crown(1), b.crown(-1));
  const count = s.n(8, 5, 3);
  for (const k of sides)
    for (let i = 0; i < count; i++) {
      const u = i / count,
        v = (i + 1) / count;
      join([k, 1, 0], a.point(k, u), a.point(k, v), b.point(k, v), b.point(k, u));
    }
}
/** @param d - The 4.65 m hatch and 2.60 m flight deck are kept level. Tilt
 * the EXTERIOR from the rear of the cockpit, not just the small grille.
 * The side crease is deliberately higher than the cabin floor: the latter
 * remains inset behind the bevel, preserving standing clearance underneath. */
function prow(d: Drawing) {
  const { p } = d,
    chin = 9.62,
    end = chin + p.nose,
    half = p.beak / 2;
  const rear = section(throat, 6.1, 2.145, 3.04, 0.69);
  const crown = section(6.11, 5.9, 2.158, 3.014, 0.662);
  const brow = section(7.49, 5.56, 2.108, 2.968, 0.555, 0.292);
  const sillLine = section(chin, 3.73, 2.07, 2.824, 0.373, 0.267);
  const tip = section(end, 2.455, half - 0.197, half + 0.396, 0.346, 0.045);
  const down = mul(up, -1),
    aft = mul(front, -1);
  const top = (k: number): Vec3 => [k * 2.81, 3.555, throat];
  const start = (k: number): Vec3 => [k * 3.015, 4.079, 5.64];
  const base = (k: number): Vec3 => [k * 2.745, 2.753, chin];
  const deck = (k: number, z: number): Vec3 => [k * 1.86, 2.42, z];
  const lip = (k: number): Vec3 => [k * (half + 0.36), 1.979, end - 0.041];
  // Centre splash shield and the two quarter-round shoulders span the
  // entire cabin. Preserve local IDs for placements and authored inspection.
  d.put("bow", "roof", "body", [0, 5.8, 6.2], "ivory", (s) => {
    band(s, rear, crown);
    band(s, crown, brow);
    const count = s.n(8, 5, 3);
    leaf(
      s,
      aft,
      rear.crown(-1),
      rear.crown(1),
      [2.145, ceiling, throat],
      [-2.145, ceiling, throat],
    );
    for (const k of sides) {
      const shoulder: Vec3 = [k * 2.145, ceiling, throat];
      for (let j = 0; j < count; j++) {
        const a = rear.point(k, j / count),
          b = rear.point(k, (j + 1) / count);
        s.sheet(aft, shoulder, a, b);
        s.sheet(front, shoulder, a, b);
      }
      leaf(s, aft, shoulder, rear.flank(k), top(k), [1.79 * k, ceiling, throat]);
      leaf(s, aft, [1.79 * k, ceiling, throat], top(k), deck(k, throat), [1.79 * k, 2.42, throat]);
    }
  });
  d.solid("bow", [0, 5.79, 6.195], [4.28, 0.215, 2.65], 0.2);
  d.box(
    "bridge",
    "floor",
    "body",
    [0, floor - 0.09, (throat + chin) / 2],
    [3.72, 0.18, chin - throat],
    "grey",
    2,
    0,
    true,
  );
  d.put("nose", "prow", "body", [0, 3, chin], "ivory", (s) => {
    band(s, sillLine, tip);
    // This belly actually falls from the deck to the front rim. It never
    // descends below the 1.86 m standing corridor on the centreline.
    s.sheet(
      down,
      deck(-1, chin),
      deck(1, chin),
      [half, 2.11, end - 0.12],
      [-half, 2.11, end - 0.12],
    );
    for (const k of sides) {
      const n = mul(across, k),
        under: Vec3 = [k * half, 2.11, end - 0.12];
      s.sheet(n, sillLine.flank(k), base(k), lip(k), tip.flank(k));
      s.sheet(down, base(k), deck(k, chin), under, lip(k));
      s.sheet(aft, deck(k, chin), base(k), sillLine.flank(k), sillLine.crown(k));
      s.sheet(aft, deck(k, chin), sillLine.crown(k), [k * 1.86, 3.73, chin]);
    }
  });
  // One broad, dark, wraparound ribbon. The two narrow joints remain
  // away from both eye rays. The top/bottom rims are not painted shadows.
  d.put("visor", "pane", "nose", mid(brow.crown(-1), sillLine.crown(1)), "glass", (s) => {
    band(s, brow, sillLine, true);
  });
  const drop = brow.height - sillLine.height,
    run = chin - brow.z;
  d.solid(
    "visor",
    mid(brow.crown(-1), sillLine.crown(1)),
    [4.24, 0.056, Math.hypot(drop, run)],
    Math.atan2(drop, run),
  );
  d.rod("lip", "trim", "bow", brow.crown(-1), brow.crown(1), 0.034, "grey", 1);
  d.box(
    "visor.base",
    "console",
    "nose",
    [0, 3.075, chin - 0.06],
    [3.72, 1.31, 0.12],
    "shadow",
    2,
    0,
    true,
  );
  const pitch = Math.atan2(0.34, p.nose);
  d.solid("nose", [0, 2.504, chin + p.nose / 2], [p.beak, 0.28, Math.hypot(p.nose, 0.34)], pitch);
  // Recess the grille behind the turned-down lip. Facet the *underside*
  // into shallow scallops rather than stacking high-contrast solid bars.
  const mouth = end - 0.125;
  d.box("snout", "grille", "nose", [0, 2.268, mouth], [2 * half - 0.111, 0.297, 0.074], "shadow");
  for (let i = 0; i < 3; i++)
    d.box(
      "slat" + String(i),
      "vent",
      "snout",
      [0, 2.163 + i * 0.111, mouth + 0.062],
      [2 * half - 0.147, 0.033, 0.055],
      "metal",
      1,
    );
  for (let i = -2; i <= 2; i++)
    d.box(
      "rib" + String(i + 2),
      "rib",
      "snout",
      [i * half * 0.34, 2.278, mouth + 0.098],
      [0.038, 0.345, 0.047],
      "grey",
      1,
    );
  for (let i = 0; i < 6; i++) {
    const a = half * (i / 3 - 1),
      b = half * ((i + 1) / 3 - 1);
    d.put(
      "flute" + String(i),
      "trim",
      "snout",
      [(a + b) / 2, 2.097, mouth],
      "grey",
      (s) => {
        const y = (j: number): Vec3 => [
          lerp(a, b, j),
          2.108 - 0.134 * Math.sin(Math.PI * j),
          mouth + 0.022,
        ];
        const count = s.n(6, 4, 2);
        for (let j = 0; j < count; j++) {
          const l = y(j / count),
            r = y((j + 1) / count);
          s.sheet(down, l, r, add(r, [0, 0.132, -0.524]), add(l, [0, 0.132, -0.524]));
          s.sheet(front, l, r, [r[0], 2.131, r[2]], [l[0], 2.131, l[2]]);
        }
      },
      1,
    );
  }
  for (const k of sides) {
    const id = hand(k) + ".hood",
      n = mul(across, k),
      lower = base(k),
      higher = top(k);
    // Horizontal crease and curved shoulder are independent of the deck inside.
    // The low edge runs downhill all the way from the neck into the nose lip.
    d.put(id, "hood", "bow", [k * 2.79, 3.74, 7.24], "ivory", (s) => {
      leaf(s, n, rear.flank(k), crown.flank(k), start(k), higher);
      leaf(s, n, higher, start(k), sillLine.flank(k), lower);
      leaf(s, n, higher, lower, deck(k, chin), deck(k, throat));
    });
    d.put(id + ".glass", "pane", id, mid(start(k), brow.flank(k)), "glass", (s) => {
      s.sheet(n, crown.flank(k), brow.flank(k), sillLine.flank(k), start(k));
    });
    d.solid(id, [k * 2.852, 3.925, 7.26], [0.185, 2.73, 4.72]);
    d.rod(id + ".strut", "trim", id, brow.crown(k), sillLine.crown(k), 0.037, "grey", 1);
    d.rod(id + ".crest", "trim", id, crown.flank(k), brow.flank(k), 0.032, "metal", 1);
    d.rod(id + ".seal", "trim", id, crown.flank(k), start(k), 0.041, "metal", 1);
    d.rod(id + ".sill", "trim", id, start(k), sillLine.flank(k), 0.032, "grey", 1);
    d.put(hand(k) + ".chin", "trim", "nose", lip(k), "grey", (s) => {
      const inner: Vec3 = [k * (half - 0.072), 2.112, end - 0.029];
      s.sheet(front, tip.flank(k), lip(k), inner, [k * (half - 0.072), 2.38, end - 0.026]);
      s.sheet(down, lip(k), inner, [k * half, 2.11, end - 0.12]);
    });
    d.put(
      id + ".lip",
      "seam",
      "nose",
      mid(sillLine.crown(k), tip.crown(k)),
      "primer",
      (s) => {
        for (const fraction of [0.49, 0.548]) {
          const joint = (a: Section, t: number): Vec3 => [a.flat * t * k, a.height + 0.004, a.z];
          s.sheet(
            up,
            joint(sillLine, fraction),
            joint(sillLine, fraction + 0.008),
            joint(tip, fraction + 0.008),
            joint(tip, fraction),
          );
        }
      },
      1,
    );
    // The short bonnet and side fillets blend an older, narrower neck into
    // the broad cabin shell without raising the inside ceiling or moving doors.
    d.put(id + ".shoulder", "skin", "neck", [k * 2.18, 4.28, 4.08], "grey", (s) => {
      const a: Vec3 = [k * 1.902, 5.33, 2.14],
        b: Vec3 = [k * 1.926, 3.179, 2.14];
      s.sheet(up, a, rear.crown(k), rear.flank(k), [k * 2.328, 4.875, 3.64]);
      s.sheet(n, a, [k * 2.328, 4.875, 3.64], top(k), b);
      s.sheet(n, [k * 2.328, 4.875, 3.64], rear.flank(k), top(k));
      s.sheet(down, b, top(k), deck(k, throat));
    });
    d.rod(
      id + ".joint",
      "seam",
      id,
      [k * 2.628, 3.32, 5.724],
      [k * 2.604, 2.803, 8.962],
      0.028,
      "metal",
      0,
    );
  }
  d.put(
    "bonnet",
    "roof",
    "neck",
    [0, 5.638, 3.36],
    "ivory",
    (s) => {
      s.sheet(up, [-1.902, 5.33, 2.14], [1.902, 5.33, 2.14], rear.crown(1), rear.crown(-1));
    },
    2,
  );
}
/** @param d - The keel ends exactly at the stair sill. Wrap the shoulder
 * transitions around the open central neck instead of extending the main
 * block through it. The two rows of landing feet share the zero datum. */
export function exterior(d: Drawing) {
  const { p } = d,
    tail = -9.45;
  d.box("body", "hull", undefined, [0, 5.32, -5.03], [7.87, 0.44, 8.86], "ivory", 2, 0, true);
  d.box(
    "keel",
    "floor",
    "body",
    [0, floor - 0.19, (tail + sill) / 2],
    [7.72, 0.38, sill - tail],
    "grey",
    2,
    0,
    true,
  );
  d.box(
    "neck",
    "roof",
    "body",
    [0, ceiling + 0.125, (throat - 0.6) / 2],
    [3.78, 0.25, throat + 0.6],
    "ivory",
    2,
    0,
    true,
  );
  d.box("aft", "wall", "body", [0, 3.87, -9.32], [7.78, 2.58, 0.26], "grey", 2, 0, true);
  d.box("jets", "jet", "aft", [0, 3.91, -9.79], [8.13, 2.17, 0.68], "primer");
  d.box("cowl", "rim", "jets", [0, 3.94, -10.09], [7.91, 1.94, 0.14], "shadow");
  for (const k of sides) {
    const h = hand(k),
      side = h + ".wall";
    d.box(side, "wall", "body", [3.85 * k, 3.85, -4.98], [0.27, 2.56, 8.95], "ivory", 2, 0, true);
    d.box(
      side + ".turn",
      "jamb",
      side,
      [k * 2.85, 3.85, -0.584],
      [2.1, 2.55, 0.23],
      "grey",
      2,
      0,
      true,
    );
    d.box(
      h + ".throat",
      "wall",
      "neck",
      [k * 1.868, 3.77, 2.16],
      [0.159, 2.67, 5.49],
      "ivory",
      2,
      0,
      true,
    );
    d.box(
      h + ".rail",
      "flange",
      h + ".throat",
      [k * 1.96, 3.23, 2.16],
      [0.16, 0.3, 5.48],
      "grey",
      1,
    );
    for (let i = 0; i < 5; i++)
      d.box(
        h + ".rib" + String(i),
        "rib",
        side,
        [k * 1.97, 4.55, 3.75 - 0.28 * i],
        [0.084, 0.72, 0.142],
        "primer",
        1,
      );
    d.box(h + ".pod", "pod", side, [k * 4.198, 3.83, -4.35], [0.9, 2.69, 9.53], "grey", 2, 0, true);
    d.box(h + ".arch", "rim", side, [k * 4, 5.2, -4.03], [0.68, 0.37, 9.42], "ivory", 1);
    for (let i = 0; i < p.vents; i++)
      d.box(
        h + ".vent" + String(i),
        "vent",
        "jets",
        [k * (0.18 + (i * 3.59) / p.vents), 3.97, -10.19],
        [0.055, 1.56, 0.093],
        "metal",
        1,
      );
    for (let i = 0; i < 2; i++)
      d.box(
        h + ".drive" + String(i),
        "drive",
        "jets",
        [k * 1.97, 3.56 + 0.8 * i, -10.163],
        [3.56, 0.52, 0.048],
        "drive",
      );
    for (const j of sides) {
      const id = h + ".well" + hand(j),
        x = k * 3.5,
        z = -4.52 + j * 3.6;
      d.box(id, "socket", "keel", [x, 2.213, z], [1.183, 0.3, 2.08], "primer", 1);
      if (!p.gear) continue;
      const foot = id + ".foot";
      d.box(foot, "foot", id, [x, 0.115, z], [1.31, 0.23, 2.12], "ivory", 2, 0, true);
      d.box(foot + ".heel", "trim", foot, [x, 0.286, z], [1, 0.136, 1.68], "grey", 1);
      d.rod(foot + ".piston", "strut", foot, [x, 0.24, z], [x, 2.24, z], 0.29, "metal");
      d.solid(foot + ".piston", [x, 1.24, z], [0.56, 2, 0.56]);
      d.rod(foot + ".shroud", "socket", foot, [x, 1.07, z], [x, 2.17, z], 0.45, "grey", 1, 0.59);
      for (const sign of sides)
        d.rod(
          foot + "." + hand(sign),
          "brace",
          foot,
          [x, 0.278, z + sign * 0.63],
          [x, 1.08, z + sign * 0.25],
          0.08,
          "dark",
          1,
        );
    }
  }
  prow(d);
}
