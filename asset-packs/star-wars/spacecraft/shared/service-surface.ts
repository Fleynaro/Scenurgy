import type { Vec3 } from "@scenurgy/contracts";
import { sample } from "./paint";
import { mul, up } from "./sheet-metal";

/** Coatings stay local to each ship. A lens may be switched off without
 * moving its socket or changing the neighbouring metal's base pigment. */
export type Stock = "under" | "plate" | "trim" | "slot" | "lamp" | "signal";
export interface Patch {
  readonly stock: Stock;
  readonly u0: number;
  readonly u1: number;
  readonly v0: number;
  readonly v1: number;
  /** Fraction of the depth available above the recessed back plane. */
  readonly lift: number;
  /** A proud lid has four visible returns, never an invisible back face. */
  readonly solid: boolean;
  readonly through: 0 | 1;
}

/** @param seed - Addressable strip identity. @param index - One longitudinal
 * sector in the run. @param count - Total sectors. @param rows - Deck count.
 * @param density - Fraction of bays with an additional mechanical fitting.
 * @returns Patches in the entire strip's normalized chart, not local boxes.
 * Distinct start and end addresses stagger vertical seams between decks.
 * At most 30% jitter on either side guarantees strictly ordered neighbours;
 * custom densities never move lamps, lips or the surrounding support frame.
 */
export function servicePatches(
  seed: number,
  index: number,
  count: number,
  rows: number,
  density: number,
) {
  const pieces: Patch[] = [];
  for (let row = 0; row < rows; row++) {
    const key = seed ^ Math.imul(row + 1, 113771);
    const pick = (n: number) => sample(key, index * 53 + n);
    const cut = (i: number) =>
      (i + (i === 0 || i === count ? 0 : 0.6 * sample(key, i * 53) - 0.3)) / count;
    const seam = (j: number) =>
      (j + (j === 0 || j === rows ? 0 : 0.34 * sample(seed, 13001 + j) - 0.17)) / rows;
    const l = cut(index),
      r = cut(index + 1),
      b = seam(row),
      t = seam(row + 1);
    const add = (
      stock: Stock,
      x: number,
      z: number,
      y: number,
      top: number,
      lift: number,
      through: 0 | 1 = 0,
      solid = false,
    ) => {
      pieces.push({
        stock,
        u0: l + (r - l) * x,
        u1: l + (r - l) * z,
        v0: b + (t - b) * y,
        v1: b + (t - b) * top,
        lift,
        through,
        solid,
      });
    };
    // Leave some of the bed exposed. Runs are long and offset; keeping the
    // heavy housings below half deck height avoids a regular wall of boxes.
    const start = 0.009 + pick(1) * 0.24,
      end = 0.992 - pick(2) * 0.2;
    const high = pick(3) > 0.5;
    const y = (high ? 0.48 : 0.02) + pick(4) * 0.065;
    const h = 0.235 + 0.161 * pick(5),
      height = 0.215 + pick(6) * 0.27;
    const dark = pick(7) < 0.12;
    // One uneven foundation strip behind the more pronounced lids. Its
    // asymmetric overlap is independent of the corners of the upper case.
    const panel = pick(29);
    if (panel < 0.66) {
      const cutback = pick(30) * 0.31;
      const ex = pick(31) > 0.5;
      add(
        panel < 0.3 ? "under" : "slot",
        ex ? 0.002 : cutback,
        ex ? 0.99 - cutback : 0.998,
        high ? 0.377 : 0.009,
        high ? 0.991 : 0.568,
        0.09,
      );
    }
    add(
      dark ? "slot" : pick(42) < 0.46 ? "under" : "plate",
      start,
      end,
      y,
      y + h,
      height,
      1,
      !dark,
    );
    // A smaller secondary hatch or short insert breaks up otherwise broad
    // blank housings. This optional stepped profile is only two quads.
    if (pick(43) < 0.68) {
      const ledge = start + (end - start) * (0.79 + 0.08 * pick(44));
      const from = y + 0.06 * h;
      add("slot", ledge, end - 0.012, from, y + 0.92 * h, height + 0.16);
      add("trim", ledge + 0.008, end - 0.022, from + 0.048, y + 0.38 * h, height + 0.198);
    }
    // A common class of shallow sleeves, edge channels and cooling fins.
    // Only the larger sleeve needs a physical return at grazing angles.
    const fitting = pick(8);
    if (pick(9) < density) {
      if (fitting < 0.34) {
        const x = start + (end - start) * pick(10) * 0.35,
          w = (end - start) * 0.49;
        add("slot", x, x + w, y + 0.07 * h, y + 0.93 * h, height + 0.045);
        for (let k = 0; k < 4; k++) {
          const u = x + w * (0.06 + k * 0.237);
          add("trim", u, u + 0.13 * w, y + 0.125 * h, y + 0.875 * h, height + 0.08);
        }
      } else if (fitting < 0.68) {
        const x = start + (end - start) * (0.2 + pick(10) * 0.45);
        add("trim", start + 0.014, x, y + h * 0.69, y + h * 0.84, height + 0.08);
        add("slot", x + 0.03, end - 0.012, y + h * 0.18, y + h * 0.67, height + 0.06);
        add("plate", x + 0.042, end - 0.025, y + h * 0.31, y + h * 0.55, height + 0.13);
      } else {
        // Interrupted conduit and two dissimilar clamps on the upper run.
        const x = 0.06 + pick(10) * 0.21;
        add("trim", x, 0.986, 0.94, 0.981, 0.61);
        add("plate", x, x + 0.068, 0.91, 0.998, 0.71);
        add("plate", 0.91, 0.945, 0.903, 0.992, 0.71);
      }
    }
    // Offset glazing in groups. Some bays have only an unlit duct or
    // bare metal. A lens is one flat polygon, never a lamp-shaped box.
    const centre = (high ? 0.125 : 0.633) + pick(11) * 0.18;
    const x = 0.05 + pick(12) * 0.415;
    const span = 0.105 + pick(13) * 0.395;
    if (pick(14) < 0.15) {
      add("plate", 0.018, x + span, centre, centre + 0.048, 0.31, 1);
      if (pick(15) < density) add("trim", x, x + span, centre - 0.066, centre - 0.033, 0.4);
      continue;
    }
    const lights = 2 + Math.floor(pick(16) * 4),
      pitch = span / lights;
    const bank = pick(28);
    const split = pick(33) < 0.48;
    // Trunking and stepped housings fill part of the space alongside the
    // socket instead of capping the face with a regular window cassette.
    const arm = x < 0.23 ? x + span + 0.03 : 0.015;
    const edge = x < 0.23 ? 0.976 : x - 0.026;
    const lo = centre - (0.055 + pick(34) * 0.065);
    const hi = centre + (0.066 + pick(35) * 0.095);
    if (bank < 0.83) {
      add(bank < 0.48 ? "plate" : "under", arm, edge, lo, hi, 0.39);
      if (split) add("trim", arm + 0.02, edge - 0.024, lo + 0.048, lo + 0.074, 0.47);
    }
    const colour = pick(17) < 0.22 ? "signal" : "lamp";
    const aperture = 0.036 + 0.045 * pick(18);
    add("slot", x - 0.019, x + span + 0.018, centre - 0.076, centre + 0.077, 0.21);
    for (let k = 0; k < lights; k++) {
      const u = x + pitch * k;
      const h = aperture * (0.48 + 0.52 * pick(38 + k));
      add(
        colour,
        u,
        u + pitch * (0.35 + 0.49 * pick(19 + k)),
        centre - h * 0.5,
        centre + h * 0.5,
        0.285,
        k === 0 || k === lights - 1 ? 1 : 0,
      );
    }
    if (!split && pick(36) < 0.71) {
      const dy = high ? 0.095 : -0.097;
      const u = x + pick(37) * 0.26 * span;
      add(colour, u, u + 0.25 * span, centre + dy - 0.021, centre + dy + 0.021, 0.29);
      add(colour, u + 0.32 * span, u + 0.48 * span, centre + dy - 0.021, centre + dy + 0.021, 0.29);
    }
  }
  return pieces;
}

/** @param patch - Shared surface chart. @param level - Geometry detail.
 * @param project - U runs along the wall, V up, lift towards the observer.
 * @param normal - Exposed side. @param tangent - Direction of increasing U.
 * @param emit - A ship's own semantic/material writer handles winding,
 * batching and units. Far drops the entire kit; Mid retains faces only.
 */
export function dress(
  patch: Patch,
  level: number,
  project: (u: number, v: number, lift: number) => Vec3,
  normal: Vec3,
  tangent: Vec3,
  emit: (n: Vec3, a: Vec3, b: Vec3, c: Vec3, d: Vec3) => void,
) {
  if (level > patch.through) return;
  const { u0, u1, v0, v1, lift } = patch;
  const A = project(u0, v0, lift),
    B = project(u1, v0, lift),
    C = project(u1, v1, lift),
    D = project(u0, v1, lift);
  emit(normal, A, B, C, D);
  if (level !== 0 || !patch.solid) return;
  const e = project(u0, v0, 0),
    f = project(u1, v0, 0),
    g = project(u1, v1, 0),
    h = project(u0, v1, 0);
  emit(mul(up, -1), e, f, B, A);
  emit(up, h, g, C, D);
  emit(mul(tangent, -1), e, h, D, A);
  emit(tangent, f, g, C, B);
}
