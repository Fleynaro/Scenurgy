import type { Finish, V } from "@scenurgy/buildings-pack/houses/draft";
import type { Elevation } from "../elevation";
import type { Izba } from "./parameters";

/** One opening in its elevation chart, before the trim is fitted. The
 * back plane of the recess belongs to a closed, unmodelled room volume. */
export interface Bore {
  /** Stable address of this window or doorway. */ readonly id: string;
  /** Horizontal centre in wall-local metres. */ readonly x: number;
  /** Rough opening width. */ readonly w: number;
  /** Height above the site, not the room floor. */ readonly y: number;
  /** Clear vertical span before fitting the sash. */ readonly h: number;
}
/** Slice one board between sorted opening boundaries, never through a pane.
 * @param from - First stock end. @param to - Other end. @param gaps - Ordered
 * window/door voids. @returns Pairs of remaining coordinates in metres. */
function cut(from: number, to: number, gaps: readonly [number, number][]) {
  const pieces: [number, number][] = [];
  let start = from;
  for (const [a, b] of gaps) {
    if (a > start + 0.001) pieces.push([start, Math.min(to, a)]);
    start = Math.max(start, b);
  }
  if (to > start + 0.001) pieces.push([start, to]);
  return pieces;
}
/** A peened end cap with two real narrow end-grain bands. Moving the bands by
 * fractions of a millimetre avoids a z fight without changing the log length.
 * Near and Mid use the same end plane; only the fine rings disappear. */
function end(
  e: Elevation,
  parent: string,
  key: string,
  x: number,
  y: number,
  z: number,
  r: number,
  t: number,
  sign: number,
  n: number,
) {
  const id = key + (sign > 0 ? ".head" : ".tail"),
    out: V = [sign * e.nz, 0, -sign * e.nx],
    at = (k: number, a: number, depth: number) =>
      e.at(
        x + sign * depth,
        y + a * r * Math.sin((2 * Math.PI * k) / n),
        z + a * t * Math.cos((2 * Math.PI * k) / n),
      ),
    ring = Array.from({ length: n }, (_, i) => at(i, 1, 0));
  e.d.face(id, "EndGrain", "beam", out, ring, { parent });
  if (e.d.level === 0)
    for (const rho of [0.43, 0.76])
      for (let k = 0; k < n; k++) {
        e.d.face(
          id,
          "EndGrain",
          "mortar",
          out,
          [
            at(k, rho, 0.001),
            at(k + 1, rho, 0.001),
            at(k + 1, rho - 0.07, 0.001),
            at(k, rho - 0.07, 0.001),
          ],
          { parent },
        );
      }
}
/** Scribe a cylindrical course. Inside a wall only the outward half changes
 * the profile. Outside the lap both halves are needed, even from the yard.
 * Retain one pick per severed log and one per exposed cut, not per facet. */
function log(
  e: Elevation,
  parent: string,
  id: string,
  a: number,
  b: number,
  y: number,
  r: number,
  t: number,
  left: boolean,
  right: boolean,
) {
  const n = e.d.level ? 6 : 12,
    z = 0.023 - t;
  const at = (u: number, k: number) =>
    e.at(u, y + r * Math.sin((2 * Math.PI * k) / n), z + t * Math.cos((2 * Math.PI * k) / n));
  for (let k = 0; k < n; k++) {
    const mid = ((k + 0.5) * Math.PI * 2) / n,
      c = Math.cos(mid);
    if (c < -0.001 && !left && !right) continue;
    e.d.face(
      id,
      "LogCourse",
      "wall",
      [e.nx * c, Math.sin(mid), e.nz * c],
      [at(a, k), at(b, k), at(b, k + 1), at(a, k + 1)],
      { parent },
    );
  }
  if (left) end(e, parent, id, a, y, z, r, t, -1, n);
  if (right) end(e, parent, id, b, y, z, r, t, 1, n);
}
/** @param e - Wall-local frame. @param p - Shared design. @param parent - Storey
 * elevation ID. @param width - Return-to-return span. @param base - Floor datum.
 * @param openings - Sorted rough openings. @param masonry - Brick bearing wall.
 * @param stagger - Returns cross street logs half a course higher.
 *
 * First close the backing with strips terminating exactly on the ordered
 * aperture edges. The contact survey represents the same volume as a single
 * box; this is a closed house, not a fabricated passable interior. */
export function layWall(
  e: Elevation,
  p: Izba,
  parent: string,
  width: number,
  base: number,
  openings: readonly Bore[],
  masonry: boolean,
  stagger: boolean,
) {
  const { d } = e,
    h = p.storeyHeight,
    half = width / 2,
    top = base + h;
  const timber = p.cut === "round" || p.cut === "hewn";
  const role: Finish = masonry ? "plaster" : timber ? "wall" : "panel";
  const relief = masonry || d.level === 2 ? 0 : p.cut === "round" ? 0.085 : 0.035;
  const breaks = Array.from(
    new Set([base, top, ...openings.flatMap((o) => [o.y, o.y + o.h])]),
  ).sort((a, b) => a - b);
  for (let k = 1; k < breaks.length; k++) {
    const lo = breaks[k - 1] ?? base,
      hi = breaks[k] ?? top;
    if (hi - lo < 0.0001) continue;
    const gaps = openings
      .filter((o) => o.y < hi && o.y + o.h > lo)
      .map((o): [number, number] => [o.x - o.w / 2, o.x + o.w / 2]);
    for (const [a, b] of cut(-half, half, gaps))
      e.box(
        parent,
        parent + ".back",
        "ExteriorWall",
        role,
        (a + b) / 2,
        (lo + hi) / 2,
        -(0.24 + relief) / 2,
        b - a,
        hi - lo,
        0.24 - relief,
        !!p.interior,
      );
  }
  if (masonry) return;
  const along = p.cut !== "upright";
  const steps = Math.round((along ? h : width) / (timber ? p.course : p.plank));
  const step = (along ? h : width) / steps,
    shift = timber && stagger ? 0.5 : 0;
  if (d.level < 2)
    for (let i = 0; i < steps + shift; i++) {
      const origin = along ? base : -half;
      const start = origin + Math.max(0, i - shift) * step,
        finish = origin + Math.min(steps, i + 1 - shift) * step;
      const gaps = openings
        .filter((o) =>
          along
            ? o.y < finish && o.y + o.h > start
            : o.x - o.w / 2 < finish && o.x + o.w / 2 > start,
        )
        .map((o): [number, number] => (along ? [o.x - o.w / 2, o.x + o.w / 2] : [o.y, o.y + o.h]));
      let j = 0;
      for (const [a, b] of cut(along ? -half : base, along ? half : top, gaps)) {
        const id = parent + ".c" + String(i) + "." + String(j++),
          u = (start + finish) / 2;
        const irregular = (d.random(id) - 0.5) * p.warp;
        if (timber) {
          const left = a === -half,
            right = b === half;
          const tail = (key: string) =>
            p.projection * (1 - p.endScatter * 0.61 * d.random(id + key));
          const l = a - (left ? tail(".l") : 0),
            r = b + (right ? tail(".r") : 0);
          if (p.cut === "round")
            log(
              e,
              parent,
              id,
              l,
              r,
              u,
              (finish - start) * 0.5,
              step * (0.32 + 0.22 * p.roundness + 0.04 * irregular),
              left,
              right,
            );
          else
            e.box(
              parent,
              id,
              "LogCourse",
              "wall",
              (l + r) / 2,
              u,
              -0.046,
              r - l,
              (finish - start) * 0.965,
              0.13 + 0.02 * irregular,
            );
        } else {
          const board = (finish - start) * (0.95 + irregular * 0.055);
          e.box(
            parent,
            id,
            "SidingBoard",
            "panel",
            along ? (a + b) / 2 : u,
            along ? u : (a + b) / 2,
            -0.016 + 0.009 * irregular,
            along ? b - a : board,
            along ? board : b - a,
            0.058,
            false,
            along ? -0.088 : 0,
          );
        }
      }
    }
  if (!timber)
    for (const side of [-1, 1])
      e.box(
        parent,
        parent + ".edge" + String(side),
        "CornerPost",
        "trim",
        side * (half - 0.064),
        base + h / 2,
        0.034,
        0.15,
        h,
        0.083,
      );
  // Terminate the projecting base course at thresholds, including the
  // connecting door to the outshot. Retain the old uninterrupted sill outside.
  const thresholds=p.interior?openings.filter(o=>o.y===base).map((o):[number,number]=>[o.x-o.w/2,o.x+o.w/2]):[];
  for(const [lo,hi] of cut(-half-.02,half+.02,thresholds))e.box(
    parent,
    parent + ".skirt",
    "WallPlate",
    "floor",
    (lo+hi)/2,
    base + p.band / 2,
    0.012,
    thresholds.length?hi-lo:width + 0.04,
    p.band,
    0.082,
  );
}
