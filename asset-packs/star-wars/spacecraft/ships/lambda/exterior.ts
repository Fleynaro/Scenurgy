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
} from "./surfaces";

/** @param s - Surface stream. @param n - Outside. @param a - First corner.
 * @param b - Next corner. @param c - Opposite corner. @param e - Final corner.
 * Duplicate winding only on a structural skin, never on the glazing. */
function leaf(s: Metal, n: Vec3, a: Vec3, b: Vec3, c: Vec3, e: Vec3) {
  s.sheet(n, a, b, c, e);
  s.sheet(mul(n, -1), a, b, c, e);
}
/** @param d - Hull drawing. The cockpit sits on top of a narrow chamfered
 * lower pan. The glass and cheeks share endpoints; there is no hidden solid
 * obscuring the pilot sightline. All survey stations are in metres. */
function prow(d: Drawing) {
  const { p } = d;
  const chin = 9.62,
    end = chin + p.nose,
    visor = 7.37,
    half = p.beak / 2;
  const left: Vec3 = [-2.15, 3.52, chin],
    right: Vec3 = [2.15, 3.52, chin],
    top: Vec3 = [-2.26, 5.19, visor],
    other: Vec3 = [2.26, 5.19, visor];
  d.put("nose", "prow", "body", [0, 3, chin], "ivory", (s) => {
    s.sheet(up, left, right, [half - 0.1, 2.79, end], [-half + 0.1, 2.79, end]);
    s.sheet(
      mul(up, -1),
      [-1.86, 2.42, chin],
      [1.86, 2.42, chin],
      [half - 0.18, 2.29, end],
      [-half + 0.18, 2.29, end],
    );
    for (const k of sides) {
      const side = mul(across, k);
      s.sheet(
        side,
        [2.15 * k, 3.52, chin],
        [2.36 * k, 3.21, chin],
        [half * k, 2.58, end],
        [(half - 0.1) * k, 2.79, end],
      );
      s.sheet(
        side,
        [2.36 * k, 3.21, chin],
        [2.36 * k, 2.84, chin],
        [half * k, 2.37, end],
        [half * k, 2.58, end],
      );
      s.sheet(
        side,
        [2.36 * k, 2.84, chin],
        [1.86 * k, 2.42, chin],
        [(half - 0.18) * k, 2.29, end],
        [half * k, 2.37, end],
      );
      s.sheet(
        front,
        [(half - 0.14) * k, 2.79, end],
        [half * k, 2.58, end],
        [half * k, 2.37, end],
        [(half - 0.18) * k, 2.29, end],
      );
    }
  });
  for (const k of sides) {
    d.put(hand(k) + ".chin", "trim", "nose", [k * 2.15, 2.82, chin], "grey", (s) => {
      s.sheet(
        mul(front, -1),
        [1.86 * k, 2.42, chin],
        [2.15 * k, 3.52, chin],
        [1.86 * k, 3.52, chin],
      );
      s.sheet(
        mul(front, -1),
        [2.15 * k, 3.52, chin],
        [2.36 * k, 2.84, chin],
        [2.36 * k, 3.21, chin],
      );
      s.sheet(
        mul(front, -1),
        [1.86 * k, 2.42, chin],
        [2.36 * k, 2.84, chin],
        [2.15 * k, 3.52, chin],
      );
    });
  }
  d.solid("nose", [0, 2.82, chin + p.nose / 2], [p.beak, 0.82, p.nose], 0.15);
  d.box("snout", "grille", "nose", [0, 2.54, end - 0.04], [p.beak - 0.25, 0.46, 0.081], "shadow");
  for (let i = 0; i < 3; i++)
    d.box(
      "slat" + String(i),
      "vent",
      "snout",
      [0, 2.41 + i * 0.133, end + 0.019],
      [p.beak - 0.26, 0.038, 0.055],
      "metal",
      1,
    );
  for (let i = -2; i <= 2; i++)
    d.box(
      "rib" + String(i + 2),
      "rib",
      "snout",
      [i * half * 0.31, 2.36, end - 0.31],
      [0.063, 0.26, 0.79],
      "grey",
      1,
      0.08,
    );
  d.box(
    "visor.base",
    "console",
    "nose",
    [0, 2.97, chin - 0.06],
    [3.72, 1.1, 0.12],
    "shadow",
    2,
    0,
    true,
  );
  d.put("visor", "pane", "nose", mid(left, other), "glass", (s) => {
    s.sheet(front, left, right, other, top);
  });
  d.solid(
    "visor",
    mid(left, other),
    [4.38, 0.056, Math.hypot(5.19 - 3.52, chin - visor)],
    Math.atan2(5.19 - 3.52, chin - visor),
  );
  d.box(
    "bow",
    "roof",
    "body",
    [0, 5.19, (throat + visor) / 2],
    [4.53, 0.18, visor - throat],
    "ivory",
    2,
    0,
    true,
  );
  d.box("lip", "trim", "bow", [0, 5.182, visor], [4.54, 0.1, 0.12], "metal", 1);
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
  for (const k of sides) {
    const id = hand(k) + ".hood",
      n = mul(across, k);
    const a: Vec3 = [2.26 * k, 5.19, visor],
      b: Vec3 = [2.15 * k, 3.52, chin],
      c: Vec3 = [2.39 * k, 3.52, 6.04],
      e: Vec3 = [2.39 * k, 4.68, 6.35];
    // Split the wraparound window where its slope changes. Keep the side console
    // above the bevel under the sill, or a dark triangle shows under the nose.
    d.put(id, "hood", "bow", [k * 2.28, 3.64, 7.24], "ivory", (s) => {
      leaf(s, n, [k * 2.26, 5.19, throat], a, e, [k * 2.39, 4.68, throat]);
      leaf(s, n, [k * 2.39, 4.68, throat], e, c, [k * 2.39, 3.52, throat]);
      leaf(s, n, [k * 2.39, 3.52, throat], c, [2.39 * k, 2.87, 6.04], [k * 2.39, 2.87, throat]);
      leaf(s, n, c, b, [2.36 * k, 3.21, chin], [2.39 * k, 3.21, 6.04]);
      leaf(
        s,
        n,
        [2.39 * k, 3.21, 6.04],
        [2.36 * k, 3.21, chin],
        [2.36 * k, 2.84, chin],
        [k * 2.39, 2.87, 6.04],
      );
      leaf(
        s,
        n,
        [k * 2.39, 2.87, throat],
        [2.36 * k, 2.84, chin],
        [1.86 * k, 2.42, chin],
        [1.86 * k, 2.42, throat],
      );
      leaf(
        s,
        mul(front, -1),
        [k * 1.8, 5.19, throat],
        [k * 2.26, 5.19, throat],
        [k * 2.39, 4.68, throat],
        [k * 1.8, 4.68, throat],
      );
      leaf(
        s,
        mul(front, -1),
        [k * 1.8, 4.68, throat],
        [k * 2.39, 4.68, throat],
        [k * 2.39, 2.87, throat],
        [k * 1.8, 2.42, throat],
      );
      s.sheet(
        mul(front, -1),
        [k * 1.8, 2.42, throat],
        [k * 2.39, 2.87, throat],
        [k * 1.86, 2.42, throat],
      );
    });
    d.put(id + ".glass", "pane", id, mid(b, e), "glass", (s) => {
      s.sheet(n, a, b, c, e);
    });
    d.solid(id, [k * 2.235, 3.68, 7.26], [0.13, 2.5, 4.72]);
    for (const [i, j, l] of [
      [a, b, "strut"],
      [b, c, "sill"],
      [c, e, "seal"],
      [e, a, "crest"],
    ] as const)
      d.rod(id + "." + l, "trim", id, i, j, 0.061, "metal", 1);
    d.box(id + ".lip", "trim", id, [k * 2.391, 3.07, 6.99], [0.04, 0.09, 1.69], "primer", 1);
  }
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
