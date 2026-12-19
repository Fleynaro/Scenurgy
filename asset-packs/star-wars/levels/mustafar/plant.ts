import {
  Frame,
  dir,
  scale,
  shift,
  beam,
  plate,
  octagon,
  radial,
  sides,
  mouth,
  rightAngle,
  Y,
  type Shop,
  type Vec3,
  type Coat,
} from "./craft";
import { guard, half } from "./transit";
import { instruments } from "./fixtures";
import type { Settings } from "./recipe";

/** A landing court exposes four native interfaces: the two long approaches,
 * the operations lookout, and the bridge crossing to the high plant. */
export const apronHalf = 4;
export function courtyard(w: Shop, c: Settings) {
  const r = apronHalf;
  plate(w, "apron", "deck", "deck", octagon(new Frame(), r, r, 1.6), 0.58, true);
  w.tube("seat", "frame", "wall", [0, -1.54, 0], [0, -0.563, 0], 3.51, 12, true, true);
  w.tube(
    "seat.core",
    "post",
    "frame",
    [0, -c.lavaDrop - 0.2, 0],
    [0, -1.3, 0],
    1.9,
    12,
    true,
    true,
  );
  for (const [i, a] of radial(4).entries()) {
    const id = "pylon." + String(i),
      p = new Frame([0, 0, 0], a + Math.PI * 0.25);
    const at = p.moved(4.22, 0, 0);
    w.box(
      id,
      "post",
      "frame",
      at.at(0, 0.66 * c.railHeight, 0),
      [0.46, 1.32 * c.railHeight, 2.31],
      true,
      at.yaw,
    );
    w.box(
      id + ".face",
      "plate",
      "wall",
      at.at(-0.217, 0.65 * c.railHeight, 0),
      [0.154, 1.07 * c.railHeight, 1.78],
      false,
      at.yaw,
    );
    if (w.lod < 2) {
      w.box(
        id + ".guide",
        "light",
        "accent",
        at.at(0, 1.36 * c.railHeight, 0),
        [0.174, 0.098, 1.91],
        false,
        at.yaw,
      );
      w.box(
        id + ".trim",
        "frame",
        "alloy",
        at.at(0, 1.25 * c.railHeight, 0),
        [0.61, 0.14, 2.398],
        false,
        at.yaw,
      );
      if (!w.lod)
        for (let k = -3; k <= 3; k++)
          w.box(
            id + ".louvre." + String(k + 3),
            "grille",
            "ink",
            at.at(-0.306, 0.63 * c.railHeight, 0.24 * k),
            [0.051, 0.78 * c.railHeight, 0.126],
            false,
            at.yaw,
          );
    }
    for (const j of sides) {
      const q = new Frame([0, 0, 0], a);
      w.box(
        id + (j > 0 ? ".b" : ".a"),
        "light",
        "warm",
        q.at(2.88, 0.006, j * 1.66),
        [2.16, 0.011, 0.062],
        false,
        q.yaw,
      );
    }
  }
  const t = [32, 20, 10][w.lod] ?? 10;
  w.tube("medallion", "grille", "frame", [0, -0.09, 0], [0, 0.006, 0], 1.98, t);
  w.tube("hub", "panel", "alloy", [0, -0.04, 0], [0, 0.01, 0], 1.47, t);
  if (!w.lod)
    for (const [i, a] of radial(24).entries())
      w.box(
        "rim." + String(i),
        "trim",
        "alloy",
        scale(dir(a), 1.726),
        [0.32, 0.023, 0.063],
        false,
        a,
      );
  return radial(4).map((a, i) => mouth("branch." + String(i), scale(dir(a), r), a));
}

/** A ring of revolution, even when its beginning and end radii differ.
 * Shared stations avoid z-fighting at bevels and avoid storing hidden caps. */
function shell(
  w: Shop,
  id: string,
  coat: Coat,
  f: Frame,
  a: number,
  b: number,
  r: number,
  s: number,
  n: number,
) {
  const point = (angle: number, y: number, d: number) =>
    f.at(d * Math.cos(angle), y, d * Math.sin(angle));
  for (const [i, t] of radial(n).entries()) {
    const u = (2 * Math.PI * (i + 1)) / n;
    const normal = shift(scale(dir(f.yaw + (u + t) / 2), b - a), Y, r - s);
    w.facet(
      id,
      "plate",
      coat,
      normal,
      point(t, a, r),
      point(t, b, s),
      point(u, b, s),
      point(u, a, r),
    );
  }
}

/** The process tower combines a thick bearing course, a stack of separate
 * metal separators and a spire with outward extraction conduits. Rotor
 * count and shaft height are independent. Only the shroud is load-bearing. */
export function separator(w: Shop, c: Settings, f = new Frame(), id = "separator") {
  const h = c.drum,
    n = c.stageCount,
    d = c.lavaDrop;
  const res = [32, 18, 10][w.lod] ?? 10;
  const p = (y: number) => f.at(0, y, 0);
  w.tube(id, "post", "frame", p(-d - 0.5), p(h * 0.75), 2.77, 16, true, true);
  shell(w, id + ".foot", "wall", f, 0, 1.35, 3.55, 2.88, res);
  w.tube(id + ".ring", "frame", "alloy", p(0.58), p(0.88), 3.35, res);
  for (let i = 0; i < n; i++) {
    const label = id + ".course." + String(i),
      step = (h * 0.68 - 1.45) / n;
    const low = 1.45 + i * step,
      rad = 3.2 - (0.27 * i) / n;
    shell(w, label, "wall", f, low, low + step * 0.63, rad, rad - 0.176, res);
    shell(
      w,
      label + ".return",
      "frame",
      f,
      low + step * 0.63,
      low + 0.71 * step,
      rad - 0.176,
      2.69,
      res,
    );
    shell(w, label + ".rim", "alloy", f, low - 0.14, low, rad - 0.26, rad, res);
    if (w.lod < 2) {
      for (const [j, a] of radial(18).entries()) {
        const u = a + 0.137;
        const v = f.moved(0, low + step * 0.814, 0, u);
        w.box(
          label + ".lens." + String(j),
          "light",
          j % 3 ? "warm" : "accent",
          v.at(2.81, 0, 0),
          [0.19, 0.063, j % 3 ? 0.25 : 0.68],
          false,
          v.yaw,
        );
        if (!w.lod) {
          w.box(
            label + ".flange." + String(j),
            "frame",
            "frame",
            v.at(rad - 0.04, -step * 0.419, 0),
            [0.228, step * 0.63, 0.124],
            false,
            v.yaw,
          );
          if (j % 3 === 0)
            for (let k = 0; k < 4; k++)
              w.box(
                label + ".tooth." + String(j) + "." + String(k),
                "grille",
                "ink",
                v.at(rad - 0.031, (-0.29 - 0.114 * k) * step, 0.357),
                [0.098, 0.059, 0.38],
                false,
                v.yaw,
              );
        }
      }
    }
  }
  shell(w, id + ".bearing", "alloy", f, h * 0.69, h * 0.733, 2.72, 3.92, res);
  w.tube(id + ".rim", "frame", "frame", p(h * 0.733), p(h * 0.757), 3.92, res);
  shell(w, id + ".spire", "wall", f, h * 0.757, h * 0.946, 3.82, 0.69, res);
  w.tube(id + ".axis", "post", "alloy", p(h * 0.89), p(h), 0.76, res);
  w.tube(id + ".beacon", "light", "accent", p(h), p(h + 0.51), 0.64, res);
  for (const [i, a] of radial(4).entries()) {
    const v = f.moved(0, 0, 0, a + Math.PI * 0.25),
      name = id + ".intake." + String(i);
    const socket = v.at(4.61, h * 0.57, 0);
    w.tube(name, "pipe", "alloy", v.at(2.53, h * 0.54, 0), socket, 0.57, res);
    w.tube(name + ".pipe", "pipe", "frame", socket, v.at(4.61, -d, 0), 0.49, res);
    if (w.lod < 2) {
      for (let k = 0; k < 4; k++) {
        const at = h * (0.12 * k + 0.08);
        w.tube(
          name + ".clamp." + String(k),
          "frame",
          "alloy",
          v.at(4.61, at - 0.14, 0),
          v.at(4.61, at + 0.14, 0),
          0.64,
          res,
        );
      }
      const tip = v.at(3.76, h + 2.91, 0);
      w.tube(name + ".aerial", "post", "frame", v.at(0.3, h - 1.4, 0), tip, 0.196, res);
      w.tube(name + ".lamp", "light", "warm", tip, shift(tip, Y, 0.27), 0.175, res);
    }
  }
  return [];
}

export const plantHalf = 10;
/** A separate hillside plant connected by a pipe and a long high gallery.
 * Its entire deck is navigable, not an image behind the near-bank rooms.
 * One uncluttered 3.2-m elbow joins the west and downstream faces. */
export function plant(w: Shop, c: Settings) {
  const r = plantHalf;
  plate(w, "deck", "deck", "deck", octagon(new Frame(), r, r, 1.53), 0.89, true);
  plate(
    w,
    "apron",
    "frame",
    "wall",
    octagon(new Frame([0, -0.86, 0]), r - 0.33, r - 0.33, 1.65),
    1.24,
    true,
  );
  const h = c.lavaDrop + 8;
  for (const s of sides)
    for (const t of sides) {
      const name = (s < 0 ? "west" : "east") + (t < 0 ? "Near" : "Far");
      w.tube(
        name,
        "post",
        "frame",
        [s * 6.91, -h, t * 6.91],
        [s * 6.91, -2, t * 6.91],
        1.64,
        12,
        true,
        true,
      );
      if (w.lod < 2) {
        w.tube(
          name + ".brace",
          "post",
          "alloy",
          [s * 6.91, -7.96, t * 6.91],
          [s * 9.35, -1.23, t * 9.35],
          0.32,
          8,
        );
        w.tube(
          name + ".band",
          "frame",
          "wall",
          [s * 6.91, -3.72, t * 6.91],
          [s * 6.91, -2.72, t * 6.91],
          2.24,
          12,
        );
      }
      const a = Math.atan2(t, s);
      guard(w, name + ".corner", new Frame(scale(dir(a), 12.88), a + rightAngle), 2.22, c);
    }
  // The high separator has radial inlets below the collars. Its footprint
  // remains beyond both marked aisles even at the shortest elevation.
  separator(w, c, new Frame([3.6, 0, -4.62]));
  for (const [i, a] of radial(4).entries()) {
    const side = new Frame([0, 0, 0], a);
    const name = "edge." + String(i);
    const gap = i === 0 || i === 1 ? half : 0;
    const u = 8.43;
    for (const t of sides)
      guard(
        w,
        name + (t < 0 ? ".left" : ".right"),
        side.moved((t * (u + gap)) / 2, 0, 9.83),
        u - gap,
        c,
      );
    if (!gap) {
      for (let j = 0; j < c.spires; j++) {
        const id = name + ".spar." + String(j),
          f = side.moved(((j - (c.spires - 1) / 2) * 15) / c.spires, 0, 9.42);
        const ht = 5.2 + 3.6 * Math.sin((Math.PI * (j + 0.5)) / c.spires);
        w.tube(
          id,
          "pipe",
          "wall",
          f.at(0, -c.lavaDrop - 5, 0),
          f.at(0, ht, 0),
          0.58,
          8,
          true,
          true,
        );
        w.tube(id + ".tip", "pipe", "frame", f.at(0, ht - 0.62, 0), f.at(0, ht + 1.7, 0), 0.34, 8);
        w.tube(
          id + ".lamp",
          "light",
          "accent",
          f.at(0, ht + 1.74, 0),
          f.at(0, ht + 2.12, 0),
          0.18,
          8,
        );
        if (w.lod < 2)
          for (const s of sides)
            w.tube(
              id + (s < 0 ? ".fore" : ".aft"),
              "post",
              "alloy",
              f.at(s * 1.08, 0.12, -0.39),
              f.at(0, ht * 0.55, 0),
              0.14,
              8,
            );
      }
    }
    w.box(name + ".trim", "frame", "alloy", side.at(0, -0.5, 10), [u * 2, 0.45, 0.26], false, a);
    if (w.lod < 2)
      for (let j = -5; j <= 5; j++) {
        w.box(
          name + ".vent." + String(j + 5),
          "frame",
          "frame",
          side.at(j * 1.5, -0.96, 9.91),
          [1.37, 0.938, 0.289],
          false,
          a,
        );
        w.box(
          name + ".guide." + String(j + 5),
          "light",
          "warm",
          side.at(j * 1.5, -0.87, 10.071),
          [0.719, 0.079, 0.052],
          false,
          a,
        );
      }
  }
  for (const i of sides) {
    const id = i < 0 ? "upstream" : "downstream";
    instruments(w, id, new Frame([-5.21, 0, 5.51 + i * 1.35], -rightAngle), c, 2.4);
    w.box(id + ".line", "light", "warm", [-5.29, 0.004, i * 1.56], [9.33, 0.011, 0.055]);
    w.box(id + ".guide", "light", "warm", [i * 1.56, 0.004, 5.29], [0.055, 0.011, 9.33]);
  }
  return [mouth("west", [-r, 0, 0], Math.PI), mouth("south", [0, 0, r], rightAngle)];
}

/** An independent launch-control lookout by the landing platform. Its
 * midpoint/chord convention mates directly with a normal Levels gate.
 * The forward arc is a glazed observation wall, not extra corridors. */
export function dispatch(w: Shop, c: Settings) {
  const r = c.observation,
    step = Math.PI / 4;
  const rad = r / Math.cos(step / 2),
    dp = r * Math.tan(step / 2);
  const ring = radial(8).map((a) => scale(dir(a + step / 2), rad));
  plate(w, "floor", "deck", "deck", ring, 0.59, true);
  plate(
    w,
    "roof",
    "plate",
    "wall",
    ring.map((p) => shift(p, Y, 4.94)),
    0.44,
    true,
  );
  const n = [32, 16, 8][w.lod] ?? 8;
  w.tube("seat", "post", "wall", [0, -9, 0], [0, -0.46, 0], r * 0.61, 12, true, true);
  shell(w, "skirt", "frame", new Frame(), -2.4, -0.47, r * 0.72, r, n);
  shell(w, "roof.flare", "alloy", new Frame(), 4.66, 5.28, r, r + 1.51, n);
  shell(w, "roof.taper", "frame", new Frame(), 5.28, 7.87, r + 1.51, r * 0.31, n);
  w.tube("roof.dish", "plate", "wall", [0, 7.27, 0], [0, 8.2, 0], r * 0.36, n);
  w.tube("roof.mast", "post", "frame", [0, 8.18, 0], [0, 13.8, 0], 0.23, 8);
  w.tube("roof.beacon", "light", "accent", [0, 13.7, 0], [0, 14.16, 0], 0.196, 8);
  for (const [i, a] of radial(8).entries()) {
    // At index 0 the local +Z points inward from the opening at −Z.
    const f = new Frame([r * Math.sin(a), 0, -r * Math.cos(a)], a);
    const id = "bay." + String(i);
    w.box(id + ".beam", "post", "frame", f.at(-dp, 2.25, 0.072), [0.316, 4.5, 0.425], true, a);
    w.box(id + ".lamp", "light", "warm", f.at(-dp, 2.37, 0.287), [0.056, 3.98, 0.025], false, a);
    w.box(id + ".canopy", "frame", "frame", f.at(0, 4.29, 0.38), [dp * 2.09, 0.37, 0.94], false, a);
    w.box(id + ".slot", "light", "warm", f.at(0, 4.098, 0.71), [dp * 1.71, 0.026, 0.108], false, a);
    if (!i) {
      for (const s of sides)
        w.box(
          id + (s < 0 ? ".left" : ".right"),
          "wall",
          "wall",
          f.at((s * (dp + c.gateWidth / 2)) / 2, 2.25, 0.125),
          [dp - c.gateWidth / 2, 4.5, 0.25],
          true,
          a,
        );
      w.box(
        id + ".top",
        "wall",
        "frame",
        f.at(0, (4.5 + c.gateHeight) / 2, 0.125),
        [c.gateWidth, 4.5 - c.gateHeight, 0.25],
        true,
        a,
      );
    } else {
      w.box(id + ".apron", "wall", "frame", f.at(0, 0.5, 0.154), [2 * dp, 1, 0.308], true, a);
      w.box(id + ".soffit", "wall", "wall", f.at(0, 3.96, 0.154), [2 * dp, 1.08, 0.308], true, a);
      const v: Vec3 = shift([0, 1.21, 0], dir(a + rightAngle), -0.125);
      const normal = shift(dir(a + rightAngle), Y, 0.125 / 1.21);
      w.panel(
        id + ".window",
        "glass",
        "glass",
        f.at(0, 2.21, 0.125),
        scale(dir(a), dp),
        v,
        normal,
        true,
      );
      if (i % 2 === 0) instruments(w, id + ".terminal", f.moved(0, 0, 1.1), c, dp * 1.38);
      if (w.lod < 2) {
        const along = scale(dir(a), 0.064);
        beam(
          w,
          id + ".bar",
          "frame",
          "alloy",
          f.at(0, 2.21, 0.125),
          along,
          v,
          scale(dir(a + rightAngle), 0.113),
        );
        for (let j = 0; j < c.shellFins; j++) {
          const offset = ((j + 0.5) / c.shellFins - 0.5) * dp * 1.65;
          w.box(
            id + ".fins." + String(j),
            "grille",
            "ink",
            f.at(offset, 3.816, 0.327),
            [(1.18 * dp) / c.shellFins, 0.39, 0.109],
            false,
            a,
          );
        }
      }
    }
    if (w.lod < 2) {
      w.tube(
        "roof.ridge." + String(i),
        "frame",
        "wall",
        f.at(-dp * 0.31, 7.9, r * 0.69),
        f.at(-dp * 1.13, 5.23, -1.07),
        0.187,
        8,
      );
      w.tube(
        id + ".beamSupport",
        "post",
        "alloy",
        f.at(-dp, -0.37, 0),
        f.at(-dp * 0.56, -3.78, r * 0.45),
        0.219,
        8,
      );
      if (!w.lod)
        for (let j = 0; j < 6; j++)
          w.box(
            id + ".signal." + String(j),
            "switch",
            j % 3 ? "accent" : "lamp",
            f.at((j - 2.5) * 0.217, 4.25, 0.861),
            [0.153, 0.059, 0.044],
            false,
            a,
          );
    }
  }
  return [mouth("apron", [0, 0, -r], -rightAngle, c)];
}
