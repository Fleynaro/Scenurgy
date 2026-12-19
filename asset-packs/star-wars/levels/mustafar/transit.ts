import {
  Frame,
  dir,
  scale,
  shift,
  beam,
  plate,
  radial,
  sides,
  mouth,
  rightAngle,
  Y,
  type Shop,
  type Vec3,
} from "./craft";
import type { Settings } from "./recipe";

/** @param f - Local X runs along the exposed side. @param run - Rail
 * extent. @param rise - Signed drop between endpoints, in metres. Posts
 * never extend across any socket; every uninterrupted leg is one component. */
export function guard(w: Shop, id: string, f: Frame, run: number, c: Settings, rise = 0) {
  const n = Math.max(1, Math.round(run / c.fixturePitch)),
    h = c.railHeight;
  const span = (run - 0.14) / n;
  const point = (u: number, h: number) => f.at(u, h + (u * rise) / run, 0);
  const u = shift(scale(dir(f.yaw), run / 2), Y, rise / 2);
  const d = dir(f.yaw + rightAngle);
  beam(w, id, "rail", "alloy", point(0, h), u, [0, 0.056, 0], scale(d, 0.067), true);
  beam(w, id + ".shoe", "rail", "frame", point(0, 0.085), u, [0, 0.085, 0], scale(d, 0.125), true);
  if (w.lod < 2)
    beam(w, id + ".centre", "rail", "frame", point(0, h * 0.48), u, [0, 0.032, 0], scale(d, 0.034));
  for (let i = 0; i <= n; i++) {
    const name = id + ".upright." + String(i);
    const offset = (i - n / 2) * span;
    w.box(name, "post", "frame", point(offset, h / 2), [0.14, h, 0.12], true, f.yaw);
    if (!w.lod)
      w.box(
        name + ".beacon",
        "light",
        "warm",
        point(offset, h + 0.074),
        [0.083, 0.086, 0.097],
        false,
        f.yaw,
      );
  }
}

/** Half width of the constant gallery, including the outboard rails. */
export const half = 2.4;

/** @param c - Turns can be mirrored; a third connection adds a branch,
 * never a horizontal opening in the floor. Sealed edges are physical rails. */
export function balcony(w: Shop, c: Settings) {
  const s = c.turnLeft ? -1 : 1;
  w.box("gallery", "deck", "deck", [0, -0.275, 0], [half * 2, 0.55, half * 2], true);
  // Repeating gallery nodes are the bearing points of the exterior trestle.
  // Reach below the working river even when its datum is lowered; the thin
  // outboard line never floats over the gorge on a hidden proxy surface.
  const depth = c.lavaDrop + 0.55;
  w.box("pier", "post", "frame", [0, -0.5 - depth / 2, 0], [1.5, depth, 1.5], true);
  w.box("pier.rim", "plate", "wall", [0, -0.86, 0], [3.85, 0.64, 3.85], true);
  for (const side of sides)
    for (const end of sides) {
      const name = "pier." + (side < 0 ? "port" : "starboard") + (end < 0 ? "Near" : "Far");
      beam(
        w,
        name,
        "post",
        "alloy",
        [1.27 * side, -2.09, 1.27 * end],
        [0.126, 0, 0],
        [side * 0.68, 1.36, end * 0.68],
        [0, 0, 0.126],
        true,
      );
    }
  guard(w, "outer", new Frame([-s * (half - 0.13), 0, 0], rightAngle), half * 2, c);
  if (!c.tee) guard(w, "end", new Frame([0, 0, half - 0.13]), half * 2, c);
  const corners = [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ] as const;
  for (const [i, [a, b]] of corners.entries()) {
    w.box(
      "corner." + String(i),
      "plate",
      "alloy",
      [a * 1.985, -0.299, b * 1.985],
      [0.68, 0.577, 0.68],
      false,
      Math.PI / 4,
    );
    if (!w.lod)
      w.box(
        "corner." + String(i) + ".stripe",
        "light",
        "warm",
        [a * 1.985, 0.006, b * 1.985],
        [0.068, 0.018, 0.35],
        false,
        Math.PI / 4,
      );
  }
  return [
    mouth("south", [0, 0, -half], -rightAngle),
    mouth("side", [s * half, 0, 0], s < 0 ? Math.PI : 0),
    ...(c.tee ? [mouth("north", [0, 0, half], rightAngle)] : []),
  ];
}

/** @param drop - Grounding adapter fall. Both end landings remain flat for
 * the entire capsule; only the central plane slopes. @param pipe - Large
 * service conduit beneath a narrow horizontal walk, not a round collider
 * pretending to be a flat route. */
export function walkway(w: Shop, c: Settings, pipe = false, drop = 0) {
  const z = c.length / 2,
    apron = drop ? 0.82 : 0,
    run = 2 * (z - apron);
  if (drop / run > 0.36) throw RangeError("Bank adapter exceeds walkable grade");
  const side = pipe ? 1.77 : half;
  const v: Vec3 = [0, -drop / 2, run / 2];
  const depth = pipe ? 0.2 : 0.35;
  // Shear the slab, do not tilt its end cuts. The interface stays vertical.
  beam(
    w,
    "walk",
    "deck",
    "deck",
    [0, -drop / 2 - depth / 2, 0],
    [side, 0, 0],
    [0, depth / 2, 0],
    v,
    true,
  );
  if (apron)
    for (const s of sides)
      w.box(
        s < 0 ? "top" : "toe",
        "deck",
        "deck",
        [0, s < 0 ? -depth / 2 : -drop - depth / 2, s * (z - apron / 2)],
        [2 * side, depth, apron],
        true,
      );
  for (const s of sides) {
    const id = s < 0 ? "left" : "right";
    const at = s * (side - 0.17);
    if (!pipe) {
      guard(w, id, new Frame([at, -drop / 2, 0], rightAngle), run, c, -drop);
      if (apron)
        for (const t of sides)
          guard(
            w,
            id + (t < 0 ? "Top" : "Toe"),
            new Frame([at, t < 0 ? 0 : -drop, t * (z - apron / 2)], rightAngle),
            apron,
            c,
          );
    } else {
      w.box(id, "rail", "frame", [at, 0.051, 0], [0.11, 0.102, c.length], true);
    }
    beam(
      w,
      id + ".carrier",
      "frame",
      "frame",
      [at, -drop / 2 - depth - 0.4, 0],
      [0.19, 0, 0],
      [0, 0.41, 0],
      v,
    );
    beam(
      w,
      id + ".light",
      "light",
      "warm",
      [at - s * 0.29, -drop / 2 + 0.004, 0],
      [0.025, 0, 0],
      [0, 0.009, 0],
      v,
    );
  }
  if (!pipe && run >= 6)
    for (const hand of sides)
      beam(
        w,
        hand < 0 ? "stringerLeft" : "stringerRight",
        "post",
        "frame",
        [hand * (side - 0.22), -drop / 2 - depth - 1.62, 0],
        [0.14, 0, 0],
        [0, 0.12, 0],
        v,
      );
  if (pipe) {
    const y = -c.pipeRadius - depth + 0.055;
    // The axial conduit is separate from its stable deck; its circular stock
    // recedes by mesh tier while conservative contact remains on the path.
    w.tube("duct", "pipe", "wall", [0, y, -z], [0, y, z], c.pipeRadius, [24, 14, 8][w.lod] ?? 8);
    if (w.lod < 2)
      for (const s of sides)
        w.tube(
          s < 0 ? "feed" : "return",
          "pipe",
          "alloy",
          [s * c.pipeRadius * 0.96, y + 0.5, -z],
          [s * c.pipeRadius * 0.96, y + 0.5, z],
          0.21,
          w.lod ? 6 : 12,
        );
  }
  const n = Math.max(1, Math.round(run / c.fixturePitch));
  for (let i = 0; i < n; i++) {
    const id = "tie." + String(i),
      t = (i + 0.5) / n,
      y = -t * drop,
      z0 = (t - 0.5) * run;
    if (w.lod < 2 && !pipe && run >= 6) {
      for (const hand of sides) {
        const left = hand * (side - 0.22),
          lo = (i / n - 0.5) * run,
          hi = ((i + 1) / n - 0.5) * run;
        const ends = [
          [left, -depth - (i * drop) / n - 0.24, lo],
          [left, -depth - ((i + 1) * drop) / n - 0.24, hi],
        ] as const;
        const foot: Vec3 = [left, y - depth - 1.62, z0];
        w.tube(
          id + (hand < 0 ? ".upperA" : ".upperB"),
          "post",
          "alloy",
          ends[0],
          foot,
          0.097,
          w.lod ? 4 : 7,
          false,
        );
        w.tube(
          id + (hand < 0 ? ".lowerA" : ".lowerB"),
          "post",
          "alloy",
          ends[1],
          foot,
          0.097,
          w.lod ? 4 : 7,
          false,
        );
        w.box(id + (hand < 0 ? ".braceA" : ".braceB"), "post", "wall", foot, [0.41, 0.47, 0.51]);
      }
    }
    if (!w.lod || (w.lod === 1 && i % 2 === 0)) {
      w.box(id, "frame", "alloy", [0, y - depth - 0.16, z0], [2 * side + 0.37, 0.32, 0.29]);
      if (pipe)
        w.tube(
          id + ".collar",
          "frame",
          "frame",
          [0, -c.pipeRadius - depth + 0.055, z0 - 0.1],
          [0, -c.pipeRadius - depth + 0.055, z0 + 0.1],
          c.pipeRadius + 0.084,
          w.lod ? 12 : 22,
        );
      if (!w.lod)
        for (let j = 0; j < 6; j++) {
          const k = (j - 2.5) / 6 / n;
          w.box(
            id + ".joint." + String(j),
            "grille",
            "ink",
            [0, y + 0.002 - k * drop, z0 + k * run],
            [2 * side - 0.72, 0.012, 0.027],
          );
        }
    }
  }
  return [mouth("low", [0, -drop, z], rightAngle), mouth("high", [0, 0, -z], -rightAngle)];
}

/** @returns Exact centre-to-chord length of the open edge at +Z.
 * The matching approach span joins that chord, never the pad radius. */
export const dockingEdge = (r: number) => Math.sqrt(r * r - half * half);

/** A milled disc has one straight approach chord. The seat, retaining
 * cylinder, skirt, threshold datum and contact do not change with LOD. */
export function landing(w: Shop, c: Settings) {
  const r = c.padRadius,
    t = Math.asin(half / r),
    arg = rightAngle + t;
  const arc = 2 * Math.PI - 2 * t;
  const p = (a: number, k: number, y: number): Vec3 => [k * Math.cos(a), y, k * Math.sin(a)];
  const ring = Array.from({ length: 65 }, (_, i) => p(arg + (arc * i) / 64, r, 0));
  plate(w, "pad", "deck", "deck", ring, 0.53, true);
  w.tube(
    "skirt",
    "frame",
    "wall",
    [0, -1.4, 0],
    [0, -0.52, 0],
    r - 0.68,
    [56, 36, 18][w.lod] ?? 18,
  );
  w.tube(
    "foundation",
    "post",
    "frame",
    [0, -9, 0],
    [0, -1.3, 0],
    r * 0.48,
    [32, 18, 10][w.lod] ?? 10,
  );
  const n = c.padSectors;
  for (let i = 0; i < n; i++) {
    const a = arg + (arc * i) / n,
      b = a + arc / n;
    const name = "pad.sector." + String(i);
    const spans = w.lod === 2 ? 1 : w.lod ? 2 : 4;
    const offset = 0.002;
    for (let j = 0; j < spans; j++) {
      const l = a + offset + ((b - a - 2 * offset) * j) / spans,
        d = a + offset + ((b - a - 2 * offset) * (j + 1)) / spans;
      w.facet(
        name,
        "panel",
        i % 3 ? "wall" : "alloy",
        Y,
        p(l, r * 0.87, 0.005),
        p(d, r * 0.87, 0.005),
        p(d, r - 0.18, 0.005),
        p(l, r - 0.18, 0.005),
      );
      if (w.lod < 2)
        w.facet(
          name + ".ring",
          "trim",
          "alloy",
          Y,
          p(l, r * 0.62, 0.003),
          p(d, r * 0.62, 0.003),
          p(d, r * 0.64, 0.003),
          p(l, r * 0.64, 0.003),
        );
    }
    w.box(
      name + ".socket",
      "post",
      "frame",
      p((a + b) / 2, r - 0.51, 0.22),
      [0.48, 0.45, 0.98],
      true,
      (a + b) / 2,
    );
    w.box(
      name + ".guide",
      "light",
      "warm",
      p((a + b) / 2, r - 0.51, 0.465),
      [0.29, 0.082, 0.71],
      false,
      (a + b) / 2,
    );
    if (w.lod < 2) {
      const yaw = (a + b) / 2;
      const d = dir(yaw);
      const u = p(yaw, r * 0.45, -5.94),
        v = p(yaw, r - 0.91, -1.27);
      w.tube(name + ".rib", "post", "frame", u, v, 0.38, 8);
      w.tube(name + ".strut", "post", "alloy", p(yaw, r * 0.48, -3.12), v, 0.173, 6);
      const w0 = yaw - (b - a) * 0.39,
        w1 = yaw + (b - a) * 0.39;
      w.facet(
        name + ".pad",
        "plate",
        i % 4 ? "frame" : "wall",
        Y,
        p(w0, r * 0.665, 0.017),
        p(w1, r * 0.665, 0.017),
        p(w1, r * 0.835, 0.017),
        p(w0, r * 0.835, 0.017),
      );
      w.box(
        name + ".inlet",
        "grille",
        "ink",
        p(yaw, r * 0.756, 0.024),
        [0.75, 0.021, 1.62],
        false,
        yaw,
      );
      if (!w.lod)
        for (let l = -3; l <= 3; l++)
          w.box(
            name + ".fin." + String(l + 3),
            "grille",
            "alloy",
            shift(p(yaw, r * 0.756, 0.044), dir(yaw + rightAngle), l * 0.22),
            [0.683, 0.036, 0.089],
            false,
            yaw,
          );
      if (i % 3 === 0) {
        w.box(
          name + ".lip",
          "plate",
          "frame",
          p(yaw, r - 0.16, -0.52),
          [0.53, 0.83, 1.64],
          false,
          yaw,
        );
        w.box(
          name + ".warm",
          "light",
          "warm",
          p(yaw, r + 0.126, -0.44),
          [0.1, 0.16, 0.71],
          false,
          yaw,
        );
      }
      const feet = scale(d, r - 1.21);
      if (i > 0 && i < n - 1 && i % 4 === 2) {
        w.tube(name + ".guidePost", "post", "frame", feet, shift(feet, Y, 1.74), 0.148, 8);
        w.tube(
          name + ".guideCap",
          "light",
          "warm",
          shift(feet, Y, 1.74),
          shift(feet, Y, 2.19),
          0.109,
          8,
        );
      }
    }
    if (!w.lod)
      w.box(
        name + ".radial",
        "trim",
        "ink",
        p(a, r * 0.63, 0.003),
        [0.48 * r, 0.008, 0.047],
        false,
        a,
      );
  }
  const edge = dockingEdge(r);
  for (const side of sides) {
    const id = side < 0 ? "port" : "starboard";
    const q = side * 1.731;
    w.box(id + ".guide", "light", "warm", [q, 0.023, edge * 0.7], [0.074, 0.02, edge * 0.59]);
    if (w.lod < 2)
      for (let j = 0; j < 7; j++)
        w.box(
          id + ".chevron." + String(j),
          "trim",
          "alloy",
          [q - side * 0.32, 0.022, edge * (0.425 + j * 0.081)],
          [0.4, 0.024, 0.084],
          false,
          side * Math.PI * 0.171,
        );
    const beam: Vec3 = [side * 3.47, 0, edge - 1.96];
    w.tube(id + ".stanchion", "post", "frame", beam, shift(beam, Y, 3.21), 0.382, 10, true, true);
    w.tube(id + ".beacon", "light", "warm", shift(beam, Y, 2.56), shift(beam, Y, 3.048), 0.438, 10);
    w.tube(id + ".base", "post", "alloy", beam, shift(beam, Y, 0.626), 0.568, 10);
  }
  return [mouth("approach", [0, 0, dockingEdge(r)], rightAngle)];
}

/** @param c - A walkable maintenance collar terminates the pipeline.
 * The collector is taller than the observer, with fins outside the arrival
 * aisle. This is a static environment, not a simulated collapsing arm. */
export function collector(w: Shop, c: Settings) {
  const h = c.armHeight,
    bottom = -c.lavaDrop + 0.7;
  const ring = radial(32).map((a) => scale(dir(a + Math.PI / 32), 4.4));
  plate(w, "apron", "deck", "deck", ring, 0.44, true);
  w.tube("body", "post", "wall", [0, bottom, 0], [0, h, 0], 1.84, 16, true, true);
  const n = [32, 16, 9][w.lod] ?? 9;
  for (const [i, y] of [bottom + 0.55, -1.25, h * 0.37, h * 0.78, h].entries()) {
    const id = "band." + String(i);
    w.tube(id, "frame", "frame", [0, y - 0.36, 0], [0, y + 0.18, 0], 2.34, n);
    if (w.lod < 2)
      w.tube(id + ".lip", "trim", "alloy", [0, y + 0.173, 0], [0, y + 0.291, 0], 2.27, n);
  }
  for (const [i, a] of radial(c.finCount).entries()) {
    const id = "vane." + String(i),
      p = (y: number, r: number) => shift(scale(dir(a), r), Y, y);
    w.box(id, "plate", "alloy", p((h + bottom) / 2, 2.016), [0.45, h - bottom, 0.41], true, a);
    if (w.lod < 2) {
      w.box(
        id + ".rim",
        "frame",
        "frame",
        p((h + bottom) / 2, 2.28),
        [0.14, h - bottom - 0.16, 0.32],
        false,
        a,
      );
      if (!w.lod)
        w.box(
          id + ".strip",
          "light",
          "accent",
          p(h * 0.63, 2.364),
          [0.048, h * 0.51, 0.053],
          false,
          a,
        );
    }
  }
  // Preserve the 3.2 m entrance at -Z and guard the remaining circumference.
  const angle = Math.asin(half / 4.25);
  const spread = Math.PI - 2 * angle;
  for (const side of sides)
    for (let i = 0; i < 5; i++) {
      const a = side * rightAngle + angle + (spread * (i + 0.5)) / 5;
      guard(
        w,
        (side > 0 ? "rimLeft." : "rimRight.") + String(i),
        new Frame(scale(dir(a), 4.25 * Math.cos(spread / 10)), a + rightAngle),
        8.5 * Math.sin(spread / 10),
        c,
      );
    }
  w.box("apron.entry", "deck", "deck", [0, -0.228, -4.18], [half * 2, 0.456, 1.64], true);
  w.box("apron.exit", "deck", "deck", [0, -0.228, 4.18], [half * 2, 0.456, 1.64], true);
  // Branches clear the ring from above. Their suspended scanning fins are
  // beyond the guards; unlike the solid inspection mast they are not floors.
  for (const side of sides) scanArm(w, side, c);
  return [mouth("collector", [0, 0, -5], -rightAngle), mouth("shore", [0, 0, 5], rightAngle)];
}

/** Suspended extraction blades have a scalloped, rising silhouette. A
 * double Warren girder leaves gaps between the drops so the river is visible
 * from the work ring. This is fixed machinery, not a moving collision rig. */
function scanArm(w: Shop, side: -1 | 1, c: Settings) {
  const title = side < 0 ? "upstream" : "downstream";
  const n = c.finCount,
    height = c.armHeight;
  const len = 9.6 + 0.44 * n;
  const point = (t: number, s: number, top: number): Vec3 => [
    side * (1.36 + t * len),
    height * (0.62 - 0.18 * t) + top * (1.34 + 0.68 * (1 - t)),
    s * (1.06 - 0.34 * t),
  ];
  const detail = [10, 7, 4][w.lod] ?? 4;
  for (const sign of sides) {
    const name = title + (sign > 0 ? ".right" : ".left");
    w.tube(name, "pipe", "alloy", point(0, sign, 1), point(1, sign, 1), 0.234, detail);
    w.tube(name + ".track", "pipe", "frame", point(0, sign, 0), point(1, sign, 0), 0.262, detail);
    for (let i = 0; i < n; i++) {
      const a = i / n,
        b = (i + 1) / n;
      w.tube(
        name + ".tie." + String(i),
        "frame",
        "wall",
        point(a, sign, i % 2),
        point(b, sign, 1 - (i % 2)),
        0.109,
        detail,
        false,
      );
    }
    if (w.lod < 2)
      w.tube(
        name + ".stay",
        "rail",
        "alloy",
        [side * 1.73, height - 0.28, sign * 0.6],
        point(0.78, sign, 1),
        0.063,
        6,
      );
  }
  for (let i = 0; i < n; i++) {
    const t = (i + 1) / n,
      name = title + ".scanner." + String(i),
      node = point(t, 0, 0);
    const end = -c.lavaDrop + 1 + 0.21 * (n - i) + 0.5 * Math.sin(2.5 * i);
    const foot: Vec3 = [node[0] + side * 0.77, end, 0];
    const mid = scale(shift(node, foot), 0.5);
    const v = scale(shift(node, foot, -1), 0.5);
    beam(w, name, "plate", "wall", mid, [(len / n) * 0.263, 0, 0], v, [0, 0, 0.58]);
    w.box(name + ".hinge", "frame", "frame", node, [(len / n) * 0.81, 0.79, 2.02 - 0.45 * t]);
    w.box(name + ".shoe", "frame", "frame", foot, [(len / n) * 0.61, 0.81, 1.48]);
    if (w.lod < 2)
      for (const sign of sides) {
        const label = name + (sign < 0 ? ".aft" : ".fore");
        const face: Vec3 = [0, 0, sign];
        beam(
          w,
          label,
          "frame",
          "alloy",
          shift(mid, face, 0.645),
          [(len / n) * 0.18, 0, 0],
          scale(v, 0.94),
          [0, 0, 0.073],
        );
        beam(
          w,
          label + ".field",
          "panel",
          "ink",
          shift(mid, face, 0.724),
          [(len / n) * 0.106, 0, 0],
          scale(v, 0.87),
          [0, 0, 0.018],
        );
        beam(
          w,
          label + ".lamp",
          "light",
          i % 2 ? "warm" : "accent",
          shift(mid, face, 0.754),
          [0.029, 0, 0],
          scale(v, 0.76),
          [0, 0, 0.012],
        );
        if (!w.lod)
          for (let j = 0; j < 6; j++)
            w.box(
              label + ".magnet." + String(j),
              "frame",
              "frame",
              shift(shift(mid, v, (j - 2.5) * 0.295), face, 0.71),
              [(len / n) * 0.527, 0.18, 0.173],
            );
      }
  }
}
