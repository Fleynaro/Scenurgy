import type { Vec3 } from "@scenurgy/contracts";
import { Lining } from "./lining";
import type { StationPlan } from "./plan";
import { type StationWriter, type Coat, Y, dir, shift, scale } from "./writer";

/** Instrument banks are authored on the same workplane as the walls.
 * This keeps rows of lamps and slotted vents usable both on an isolated
 * lectern and on the wall of a much longer equipment gallery. */
function readout(
  face: Lining,
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  depth: number,
  paint: Coat,
) {
  const w = face.w;
  face.plate(id, "screen", "frame", x, y, width, height, depth, 0.065);
  face.plate(id + ".lcd", "screen", "ink", x, y, width * 0.93, height * 0.88, depth + 0.009, 0.034);
  face.plate(
    id + ".head",
    "light",
    paint,
    x,
    y + height * 0.3,
    width * 0.8,
    height * 0.07,
    depth + 0.014,
  );
  if (w.lod === 2) return;
  const rows = w.lod ? 2 : 4;
  // A deliberately sparse instrument graphic: a changing bar and its
  // separate key, not rasterised text or a captured display from the map.
  for (let j = 0; j < rows; j++) {
    const v = y + height * (0.14 - ((j + 0.5) * 0.46) / rows),
      k = id + ".row." + String(j);
    const span = width * (0.18 + (0.39 * ((w.c.seed + Math.floor(x * 17) + j * 11) & 15)) / 15);
    face.plate(
      k,
      "lens",
      j === 0 ? "lamp" : paint,
      x - width * 0.31 + span / 2,
      v,
      span,
      height * 0.031,
      depth + 0.014,
    );
    face.plate(
      k + ".key",
      "switch",
      j % 2 ? "alloy" : paint,
      x + width * 0.36,
      v,
      width * 0.083,
      height * 0.055,
      depth + 0.014,
    );
  }
}
function instruments(face: Lining, id: string, width: number, height: number, paint: Coat) {
  const w = face.w,
    count = w.c.consoles,
    q = (width - 0.34) / count;
  face.box(id, "console", "frame", 0, height / 2, width, height, 0.32, 0, true);
  face.plate(id + ".lip", "frame", "alloy", 0, height * 0.14, width * 0.94, 0.17, 0.33, 0.078);
  for (let i = 0; i < count; i++) {
    const k = id + ".bay." + String(i),
      u = (i + 0.5 - count / 2) * q;
    readout(face, k, u, height * 0.63, q * 0.9, height * 0.53, 0.33, paint);
    if (w.lod === 0)
      for (let j = 0; j < 4; j++)
        face.plate(
          k + ".key." + String(j),
          "switch",
          j === 1 ? "accent" : "alloy",
          u + q * (j - 1.5) * 0.17,
          height * 0.28,
          q * 0.12,
          0.047,
          0.34,
        );
  }
}

/** Both projectors use the same radial frame. Walking axes remain empty:
 * even with the largest radius, its nearest edge stays 2.5 m from X=0.
 * The briefing version has a recessed dark worktop; the control version
 * adds a cyan field bounded by two rings and peripheral emitter posts. */
function roundTable(p: StationPlan, w: StationWriter, holo: boolean) {
  const { c, x, z } = p,
    r = c.radius;
  const base: Vec3 = [-x * 0.61, 0, holo || c.left ? -z * 0.61 : 0];
  const id = "station.dais";
  const disc = (name: string, coat: Coat, rad: number, y: number, h: number, physical = false) => {
    w.tube(
      id + "." + name,
      name === "field" ? "lens" : "table",
      coat,
      shift(base, Y, y),
      shift(base, Y, y + h),
      rad,
      physical ? 20 : w.lod === 2 ? 10 : 28,
      true,
      physical,
    );
  };
  w.partAt(id, "table", base);
  disc("foot", "ink", r * 0.84, 0, 0.22, true);
  disc("waist", "frame", r * 0.66, 0.22, 0.48, true);
  disc("rim", "alloy", r, 0.7, 0.27, true);
  disc("cap", "ink", r * 0.97, 0.97, 0.06);
  disc("field", holo ? "blue" : "wall", r * 0.72, 1.03, 0.025);
  // Fixed-segment rims keep all controls attached to the work surface,
  // independent of purely decorative tessellation below.
  const n = 4 * c.consoles;
  for (let i = 0; i < n; i++) {
    const a = (i * 2 * Math.PI) / n,
      tangent = a + Math.PI / 2,
      d = dir(a);
    const k = id + ".sector." + String(i),
      q = 2 * Math.sin(Math.PI / n) * r;
    const centre = shift(shift(base, d, r * 0.85), Y, 1.057);
    w.box(k, "console", "frame", centre, [q * 0.62, 0.074, r * 0.18], false, tangent);
    if (w.lod !== 2)
      for (let j = 0; j < 3; j++)
        w.box(
          k + ".key." + String(j),
          "switch",
          j === 0 ? "accent" : j === 1 ? "lamp" : "alloy",
          shift(shift(centre, dir(tangent), q * 0.15 * (j - 1)), Y, 0.043),
          [q * 0.1, 0.018, r * 0.08],
          false,
          tangent,
        );
  }
  if (holo) {
    for (const sign of [-1, 1]) {
      const foot = shift(base, [1, 0, 0], sign * r * 0.86);
      w.tube(
        id + ".node." + String(sign + 1),
        "post",
        "frame",
        shift(foot, Y, 1.02),
        shift(foot, Y, 1.52),
        0.14,
        8,
      );
      w.tube(
        id + ".lamp." + String(sign + 1),
        "light",
        "blue",
        shift(foot, Y, 1.52),
        shift(foot, Y, 1.62),
        0.12,
        8,
      );
    }
    disc("reticle", "ink", r * 0.49, 1.056, 0.008);
    disc("centre", "blue", r * 0.475, 1.064, 0.009);
  }
  // Overhead luminous hoop. Use real chord endpoints so coarse LOD still
  // reads as a continuous annular fixture rather than a filled disc.
  for (let j = 0; j < 4; j++) {
    const d = shift(base, dir((j * Math.PI) / 2), r);
    w.tube(
      id + ".drop." + String(j),
      "post",
      "frame",
      shift(d, Y, c.height - 0.19),
      shift(d, Y, c.height),
      0.054,
      6,
      false,
    );
  }
  const seg = w.lod === 2 ? 12 : 32;
  for (let i = 0; i < seg; i++) {
    const a = ((i + 0.5) * 2 * Math.PI) / seg;
    const centre = shift(shift(base, Y, c.height - 0.29), dir(a), r * Math.cos(Math.PI / seg));
    const width = 2 * r * Math.sin(Math.PI / seg);
    w.box(
      id + ".hoop." + String(i),
      "frame",
      "ink",
      centre,
      [width + 0.03, 0.33, 0.26],
      false,
      a + Math.PI / 2,
    );
    w.box(
      id + ".arc." + String(i),
      "light",
      holo ? "blue" : "lamp",
      shift(centre, Y, -0.18),
      [width, 0.064, 0.14],
      false,
      a + Math.PI / 2,
    );
  }
}

/** Staggered podium, with two 160 mm risers open towards the aisle.
 * The rear equipment and desk share a corner, not the through-path. */
function operations(p: StationPlan, w: StationWriter) {
  const { x, z } = p;
  const f = new Lining(w, [x - 2.94, 0, z - 0.37], Math.PI),
    id = "station.podium";
  for (let i = 0; i < 2; i++) {
    const depth = 5.04 - i * 0.44;
    f.box(
      id + ".step." + String(i),
      "tread",
      "deck",
      0,
      0.08 + i * 0.16,
      4.92,
      0.16,
      depth,
      0,
      true,
    );
    f.plate(
      id + ".nose." + String(i),
      "trim",
      "alloy",
      0,
      0.125 + i * 0.16,
      4.87,
      0.044,
      depth + 0.002,
    );
  }
  instruments(new Lining(w, f.at(0, 0.32), f.yaw), id + ".red", 4.64, 2.82, "accent");
  f.box(id + ".desk", "console", "frame", 0, 0.83, 2.87, 1.02, 0.62, 2.29, true);
  f.box(id + ".lip", "frame", "alloy", 0, 1.31, 3.08, 0.16, 0.89, 2.18);
  // Angle the outer displays inward, sharing an edge with the centre pair.
  for (let i = -1; i <= 1; i++) {
    const g = new Lining(w, f.at(i * 1.014, 1.39, 2.52 + Math.abs(i) * 0.14), f.yaw + i * 0.29);
    const key = id + ".monitor." + String(i + 1);
    g.box(key, "screen", "wall", 0, 0.36, 1, 0.72, 0.105);
    readout(g, key + ".readout", 0, 0.36, 0.96, 0.68, 0.111, "blue");
  }
}

/** Equipment alcove framed by a bevelled hood. Broad vertical slots and
 * readouts use the wall kit; supports slope inward without touching doors. */
function equipment(p: StationPlan, w: StationWriter, side: number, run: number, name: string) {
  const f = new Lining(w, [side * (p.x - 0.38), 0, run * p.z * 0.625], (side * Math.PI) / 2);
  const key = "station." + name;
  instruments(f, key, 4.56, 2.68, side > 0 ? "accent" : "blue");
  for (const s of [-1, 1]) {
    const id = key + ".pillar." + String(s + 1);
    f.box(id, "frame", "ink", s * 2.34, 1.56, 0.43, 3.12, 0.74, 0, true);
    f.light(id + ".strip", s * 2.34, 1.56, 0.302, 2.88, s > 0, 0.75);
    w.tube(
      id + ".rake",
      "frame",
      "frame",
      f.at(s * 2.34, 3, 0.46),
      f.at(s * 1.7, 3.81, 0.46),
      0.26,
      6,
    );
  }
  f.box(key + ".hood", "frame", "frame", 0, 3.84, 3.72, 0.4, 0.72);
  f.plate(key + ".sill", "light", "lamp", 0, 3.81, 2.27, 0.054, 0.73);
}

/** A static dark viewport with an internal star plate, NOT an exterior
 * connection. Its pane uses transmissive optical slots, its back is opaque. */
function lookout(p: StationPlan, w: StationWriter) {
  const f = new Lining(w, [p.x - 0.48, 0, -p.z * 0.62], Math.PI / 2),
    k = "station.scope";
  f.box(k, "frame", "ink", 0, 2.48, 4.8, 3.8, 0.14, 0, true);
  if (!w.lod)
    for (let i = 0; i < 63; i++) {
      const u = Math.sin((i + 1) * 353 + p.c.seed) * 2.04,
        v = 2.82 + Math.cos((i + 7) * 73) * 1.1;
      f.plate(k + ".star." + String(i), "light", "lamp", u, v, 0.015, 0.015, 0.154);
    }
  f.plate(k + ".pane", "glass", "glass", 0, 2.77, 4.68, 2.55, 0.17);
  for (const s of [-1, 1])
    w.tube(
      k + ".mullion." + String(s + 1),
      "frame",
      "alloy",
      f.at(s * 2.16, 1.31, 0.26),
      f.at(s * 1.64, 4.1, 0.26),
      0.136,
      6,
    );
  instruments(new Lining(w, f.at(0, 0, 0.29), f.yaw), k + ".rack", 4.54, 1.48, "accent");
  const origin: Vec3 = [p.x - 2.62, 0, p.z - 2.62],
    H = p.c.height;
  w.tube("station.lift", "lift", "alloy", origin, shift(origin, Y, H), 1.8, 20, true, true);
  const g = new Lining(w, shift(origin, dir((-3 * Math.PI) / 4), 1.8), (3 * Math.PI) / 4);
  g.box("station.lift.leaves", "hatch", "frame", 0, 1.84, 2.68, 3.68, 0.64, -0.61, true);
  g.plate("station.lift.gap", "trim", "ink", 0, 1.78, 0.058, 3.52, 0.039);
  g.plate("station.lift.readout", "light", "accent", 0, 3.48, 0.68, 0.072, 0.044);
  for (let i = 0; i < 12; i++)
    w.panel(
      "station.lift.stripe." + String(i),
      "trim",
      i % 2 ? "warm" : "ink",
      g.at((i - 5.5) * 0.22, 0.009, 0.23),
      scale(g.u, 0.107),
      scale(g.n, 0.16),
      Y,
    );
}

/** Common pipe run above the guaranteed 3.8 m headroom. The central row of
 * luminaires remains clear; distribution is independent of room length. */
function utility(p: StationPlan, w: StationWriter, grate: boolean) {
  const { c, x, z } = p;
  for (const s of [-1, 1]) {
    // Leave the control table's overhead ring free: only the service
    // gallery calls for a mirrored chase on the negative-X side.
    if (!grate && s < 0) continue;
    const id = "station.utility." + String(s + 1);
    for (let i = 0; i < c.pipes; i++) {
      const u = s * (1.42 + i * 0.55),
        v = c.height - 0.32,
        k = id + ".pipe." + String(i);
      w.tube(
        k,
        "pipe",
        i % 2 ? "frame" : "alloy",
        [u, v, -z],
        [u, v, z],
        0.188,
        w.lod === 2 ? 6 : 12,
        false,
      );
      if (w.lod !== 2)
        for (let j = -2; j <= 2; j++) {
          const t = (z * j) / 2.6;
          w.tube(
            k + ".collar." + String(j + 2),
            "frame",
            "ink",
            [u, v, t - 0.1],
            [u, v, t + 0.1],
            0.22,
            8,
          );
        }
    }
    if (!grate) continue;
    for (const sign of [-1, 1]) {
      const v = (sign * (z + 2.72)) / 2,
        k = id + ".rack." + String(sign + 1);
      const f = new Lining(w, [s * (x - 0.25), 0, v], (s * Math.PI) / 2);
      const width = z - 3.6;
      f.box(k, "frame", "ink", 0, c.height / 2, width, c.height, 0.12, 0, true);
      for (let i = 0; i < c.pipes; i++) {
        const u = ((i + 0.5 - c.pipes / 2) * (width - 0.32)) / c.pipes;
        const sub = k + ".riser." + String(i);
        w.tube(
          sub,
          "pipe",
          i % 2 ? "wall" : "alloy",
          f.at(u, 0, 0.44),
          f.at(u, c.height, 0.44),
          0.24,
          12,
          false,
          true,
        );
        if (w.lod !== 2)
          for (const y of [0.6, 2.32, 3.3])
            w.tube(
              sub + ".clamp." + String(Math.round(10 * y)),
              "frame",
              "frame",
              f.at(u, y, 0.44),
              f.at(u, y + 0.23, 0.44),
              0.3,
              10,
            );
      }
      f.box(k + ".rail", "rail", "alloy", 0, 1.12, width, 0.12, 0.12, 1.33, true);
      for (const side of [-1, 1])
        f.box(
          k + ".post." + String(side + 1),
          "post",
          "accent",
          side * (width / 2 - 0.06),
          0.56,
          0.12,
          1.12,
          0.12,
          1.33,
          true,
        );
    }
  }
  if (grate) {
    const n = Math.ceil(c.depth / (w.lod === 2 ? 0.51 : 0.19));
    w.panel("station.grate", "grille", "ink", [0, 0.008, 0], [1.83, 0, 0], [0, 0, z], Y);
    for (let j = 0; j < n; j++)
      w.panel(
        "station.grate.slat." + String(j),
        "grille",
        "alloy",
        [0, 0.014, c.depth * ((j + 0.5) / n - 0.5)],
        [1.79, 0, 0],
        [0, 0, 0.046],
        Y,
      );
  }
}

/** Add pilasters OUTSIDE side passages, including the shortest 6 m
 * elbow. Lit faces are the same segmented strip as on the wall kit. */
function pilasters(p: StationPlan, w: StationWriter) {
  const { x, z, c } = p;
  for (const side of [-1, 1])
    for (const sign of [-1, 1]) {
      const k = "station.pier." + String(side + 1) + String(sign + 1);
      const f = new Lining(
        w,
        [side * (x - 0.31), 0, (sign * (z + 2.22)) / 2],
        (side * Math.PI) / 2,
      );
      w.tube(k, "post", "frame", f.origin, f.at(0, c.height), 0.264, 12, true, true);
      if (c.lamps) f.light(k + ".strip", 0, c.height / 2, 0.29, c.height - 0.28, false, 0.28);
      if (!w.lod)
        for (const [i, y] of [
          [0, 0],
          [1, c.height - 0.18],
        ] as const)
          w.tube(
            k + ".band." + String(i),
            "frame",
            "alloy",
            f.at(0, y),
            f.at(0, y + 0.18),
            0.29,
            12,
          );
    }
}

/** Each family is a composition of independent workplanes, never a
 * complete level or a bundle of hardcoded screenshot coordinates. */
export function dress(p: StationPlan, w: StationWriter) {
  switch (p.kind) {
    case "spine":
      pilasters(p, w);
      break;
    case "briefing":
      roundTable(p, w, false);
      equipment(p, w, 1, 1, "register");
      break;
    case "operations":
      operations(p, w);
      equipment(p, w, -1, -1, "tally");
      break;
    case "instrument":
      equipment(p, w, 1, 1, "board");
      equipment(p, w, -1, -1, "boardb");
      break;
    case "control":
      roundTable(p, w, true);
      lookout(p, w);
      utility(p, w, false);
      break;
    case "service":
      utility(p, w, true);
      break;
  }
}
