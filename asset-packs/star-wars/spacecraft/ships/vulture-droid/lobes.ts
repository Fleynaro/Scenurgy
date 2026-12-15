import type { GalleryGeometryQuality as Quality } from "@scenurgy/asset-sdk";
import { sleeve, tine } from "./hardware";
import { bearings } from "./stance";
import type { Vec3 } from "@scenurgy/contracts";
import { curve, side, fore, type Skin, type Frame, shift } from "../../../shared/deck-vehicle/skin";
import { stand } from "../../../shared/deck-vehicle/stand";
import type { Paint } from "../../../shared/deck-vehicle/identity";
import type { VultureDroidControls as Params } from "./parameters";
type Kit = Skin<Params>;

/** @param m - Checked model writer. @param sign - Port (−1) or starboard.
 * @param k - Upper (+1) or lower (−1) shell. Each shell is a real half
 * superellipse, not one thick capsule: the dark through-gap at either end
 * is part of the silhouette.
 * @param quality - Near tessellation budget. Axial cuts are also panel
 * stations so a worn paint break cannot float off its curved surface. */
function vane(m: Kit, sign: number, k: number, quality: Quality) {
  const p = m.p,
    d = p.length / 2,
    h = p.height / 2,
    w = p.lobeWidth / 2,
    x = sign * (p.span / 2 - w),
    y = p.standHeight + h,
    gap = p.cleft * h;
  const name = (sign < 0 ? "port" : "starboard") + (k < 0 ? ".lower" : ".upper");
  const arc = { eco: 10, standard: 16, high: 22, ultra: 32 }[quality];
  const sides = m.lod === 0 ? arc : m.lod === 1 ? 10 : 6;
  const grid = m.lod === 0 ? arc + 2 : m.lod === 1 ? 12 : 8;
  const cuts = new Set<number>([-1, 0, 1]);
  for (let i = 1; i < grid; i++) cuts.add((2 * i) / grid - 1);
  // Close break lines are merged at coarser levels to avoid needle strips.
  for (const t of [-p.aftStripe, p.stripe])
    for (const b of [-0.047, 0, 0.047]) {
      if (m.lod === 2 && b === 0) continue;
      const v = t + b;
      for (const u of cuts) if (Math.abs(v - u) < 0.021) cuts.delete(u);
      cuts.add(v);
    }
  if (m.lod === 0)
    for (const f of [-0.97, -0.93, -0.906, 0.907, 0.942, 0.975]) {
      if (Array.from(cuts).every((a) => Math.abs(a - f) > 0.014)) cuts.add(f);
    }
  // A continuous stripe cut moves along the surface, never above it. Each
  // pennant is a tapered enamel wedge between a skew seam and a straight
  // one, repeated at a measured pitch. Keep the reserved band clear of the
  // nearest extreme aft stripe (0.29 - 0.047). Identical in all three LODs.
  const left = -0.21,
    right = 0.25;
  const pitch = (right - left) / Math.max(1, p.markings);
  if (p.markings) {
    for (const t of cuts) if (t > left - 0.01 && t < right + 0.01) cuts.delete(t);
    for (let i = 0; i < p.markings; i++) {
      cuts.add(left + i * pitch);
      cuts.add(left + (i + 0.5) * pitch);
    }
    cuts.add(right);
  }
  const z = Array.from(cuts).sort((u, v) => u - v);
  const radius = (t: number) => 0.066 + 0.934 * Math.pow(Math.max(0, 1 - t * t), p.fullness * 1.1);
  const level = (t: number) => y + k * gap * (1 - (1 - p.taper) * Math.abs(t));
  const cap = h - gap - 0.027;
  const at = (station: number, i: number): Vec3 => {
    const band = (station - left) / pitch;
    const v = sign > 0 ? i / sides : 1 - i / sides;
    const diagonal =
      p.markings && station > left && station < right && Math.abs((band % 1) - 0.5) < 0.001;
    // The 8% margin prevents collapse at the tip of each wedge.
    const t = diagonal
      ? station + pitch * 0.42 * Math.max(-1, Math.min(1, (v - 0.31) * 5))
      : station;
    const a = (Math.PI * i) / sides;
    return [
      x + w * curve(Math.cos(a), p.crown) * radius(t),
      level(t) + k * cap * curve(Math.sin(a), p.crown) * Math.pow(radius(t), 1.3),
      d * t,
    ];
  };
  const normal = ([u, v, z]: Vec3): Vec3 => {
    const t = z / d,
      r = radius(t),
      a = w * r,
      b = cap * r ** 1.3;
    // Local superellipse gradient with a tapered axial component. The
    // shaded line at the seam still inherits the two physical curvatures.
    return [
      curve((u - x) / a, 2 / p.crown - 1),
      (curve((v - level(t)) / b, 2 / p.crown - 1) * w) / cap,
      (t * 0.225) / (0.22 + r),
    ];
  };
  m.partId(name, "vane");
  // End caps remain separate semantic surfaces; their dark paint carries
  // the weathered termination around the underside of the wing.
  for (const j of [-1, 1]) {
    const mid: Vec3 = [x, level(j), j * d];
    for (let i = 0; i < sides; i++) m.face("inset", [0, 0, j], mid, at(j, i), at(j, i + 1));
  }
  for (let i = 0; i < z.length - 1; i++) {
    const a = z[i],
      b = z[i + 1];
    if (a === undefined || b === undefined) throw new RangeError("Missing wing station");
    const t = (a + b) * 0.5,
      tip = Math.abs(t) > 0.882;
    const band = Math.abs(t - (t < 0 ? -p.aftStripe : p.stripe)) < 0.046;
    const plate = t < -0.42 ? "detail" : t > 0.26 ? "faded" : "shell";
    const cell = (t - left) / pitch;
    m.partId(name + ".well", "well");
    m.face(
      tip ? "inset" : band ? "strut" : "dark",
      [0, -k, 0],
      at(a, 0),
      at(b, 0),
      at(b, sides),
      at(a, sides),
    );
    for (let j = 0; j < sides; j++) {
      const chord = (j + 0.5) / sides;
      const outside = sign > 0 ? chord : 1 - chord;
      const edge = outside < p.lip || outside > 1 - p.lip;
      const wedge =
        cell > 0 && cell < p.markings && cell % 1 > 0.5 && outside >= p.lip && outside < 0.54;
      const paint: Paint = wedge
        ? "trim"
        : band
          ? edge
            ? "joint"
            : "strut"
          : edge
            ? "dark"
            : tip
              ? "strut"
              : plate;
      const part = wedge
        ? ".pennant" + String(Math.floor(cell))
        : band
          ? t > 0
            ? ".fore"
            : ".aft"
          : edge
            ? ".lip"
            : tip
              ? ".cap"
              : "";
      m.partId(name + part, wedge ? "mark" : band ? "rib" : edge ? "edge" : tip ? "case" : "vane");
      m.face(
        paint,
        [Math.cos(chord * Math.PI), k * Math.sin(chord * Math.PI), 0],
        at(a, j),
        at(a, j + 1),
        at(b, j + 1),
        at(b, j),
        normal,
      );
    }
  }
  // The optical trim belongs in the recessed seam, ahead of the wing
  // bridge. Its rim overlaps the underside, never the opposite lobe.
  // Do not turn the forehead sensor or painted end caps into emitters.
  if (m.lod < 2) {
    const t = 0.3,
      r = Math.min(0.038, gap * 0.17),
      n = m.lod === 0 ? 8 : 6;
    const lens = fore([x, level(t) - k * r * 0.78, t * d]);
    m.partId(name + ".well.inlay", "collar");
    m.ring("strut", lens, [r * 1.6, r, -r], [r * 1.35, r * 0.84, 0], n);
    m.ring("dark", lens, [r * 1.35, r * 0.84, 0], [0, 0, 0], n);
    m.partId(name, "vane");
  }
  tine(m, name, x, k);
  sleeve(m, name, sign, k);
  m.partId(name, "vane");
  // Preserve the negative space between the lobes in the physical outline
  // too. Four fixed samples per half capture taper independently of LOD.
  for (let j = 0; j < 8; j++) {
    const t = (j - 3.5) / 4,
      extent = cap * radius(t) ** 1.3;
    m.box(
      [x, level(t) + (k * extent) / 2, t * d],
      [w * 1.69 * radius(t), extent, d / 4],
      null,
      true,
    );
  }
}

/** @param m - Current nominal vehicle. @param frame - Hub's outward side.
 * @param name - Occurrence address. Only this short join fills the cleft. */
function flange(m: Kit, frame: Frame, name: string) {
  const r = m.p.height * 0.132;
  m.partId(name + ".flange", "disc");
  m.ring("joint", frame, [r * 1.1, r, 0], [r * 0.96, r * 0.86, 0.015]);
  m.ring("strut", frame, [r * 0.96, r * 0.86, 0.015], [r * 0.77, r * 0.68, 0.019]);
  m.ring("dark", frame, [r * 0.77, r * 0.68, 0.019], [0, 0, 0.019]);
  if (m.lod < 2) {
    m.disc("detail", frame, r * 0.43, 0.025);
    m.disc("joint", frame, r * 0.247, 0.031);
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      m.disc(
        "gloss",
        shift(frame, r * 0.85 * Math.cos(a), r * 0.77 * Math.sin(a)),
        r * 0.036,
        0.025,
        6,
      );
    }
  }
}
/** @param m - Current occurrence. @param quality - Near contour budget.
 * The tucked side of the transverse fairing leaves the swing paths clear.
 * The solid boss sits inboard; only the concentric shaft projects through
 * the moving parts. Display posts are separate, optional ground fixtures. */
export function lobes(m: Kit, quality: Quality) {
  const { p } = m;
  const { y, z } = bearings(p);
  for (const sign of [-1, 1]) {
    const name = sign < 0 ? "port" : "starboard";
    const w = p.lobeWidth,
      x = (sign * (p.span - w)) / 2;
    m.partId(name, "pod");
    m.box(
      [x - sign * w * 0.565, y, z],
      [w * 0.28, p.height * 0.205, p.length * 0.087],
      "joint",
      true,
    );
    m.partId(name + ".bridge", "root");
    m.box(
      [x - sign * w * 0.37, y, z],
      [w * 0.65, p.height * 0.117, p.length * 0.05],
      "strut",
      true,
    );
    flange(m, side([x - sign * w * 0.46, y, z], sign), name);
    for (const k of [-1, 1]) vane(m, sign, k, quality);
    // Low flight skids swing with the lower shell, never hovering behind
    // after unfolding. The optional tall inspection jig stays on the deck.
    const pad = name + (p.standHeight > 0 ? ".pad" : ".lower.pad");
    stand(m, pad, x, 0, 0.312, 0.73, 0.09);
  }
}
