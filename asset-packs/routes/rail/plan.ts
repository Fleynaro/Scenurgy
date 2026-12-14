import { checkPath, dot, offset, routeFrame, routePort, shift, sub } from "../core/index.js";
import type { Point, RouteFrame, RoutePath, RoutePort } from "../core/index.js";
import { railParameters } from "./parameters";
import type { RailParameters } from "./parameters";

/** Caller-owned local frame. Do not translate float32 meshes to world kilometres. */
export interface RailPlacement {
  /** Top between running heads at the beginning of the through road, m. */
  readonly origin?: Point;
  /** Facing in plan: positive from +Z towards +X, degrees. */
  readonly heading?: number;
}
/** A through track owns uninterrupted surfaces. Secondary curves yield at
 * stock rails, sleepers and the upper ballast table, not at arbitrary samples. */
export interface RailRun {
  /** Persistent local name, independent of order and tessellation. */
  readonly id: string;
  /** The same arc and spatial derivative used for every route family. */
  readonly path: RoutePath;
  /** External endpoints only. Tangent splits inside the formation are not sockets. */
  readonly exposed: readonly ("start" | "end")[];
  /** Secondary strokes are cut against signed lateral centre offsets of through tracks. */
  readonly yieldTo: readonly number[];
}
/** @param p - Checked brick assignment. @returns Positive dimensions about
 * the rail-top datum. A sleeper overhang is measured beyond the outside of
 * each head, not from its centre; gauge always means the inside faces. */
function dimensions(p: RailParameters) {
  const railCenter = (p.gauge + p.headWidth) / 2;
  const tieHalf = p.gauge / 2 + p.headWidth + p.overhang;
  const shelf = tieHalf + p.shoulder;
  const height = p.railHeight + p.sleeperHeight;
  return {
    railCenter,
    tieHalf,
    shelf,
    height,
    width: 2 * (shelf + p.batter),
    depth: height + p.bedDepth,
  };
}
/** @param edits - Sparse controls. @returns Nominal dimensions to plan a
 * supporting embankment or bridge (width and depth include both shoulders). */
export const railSection = (edits: Partial<RailParameters> = {}) =>
  dimensions(railParameters(edits));
export type Section = ReturnType<typeof dimensions>;
/** @param position - Plan origin. @param p - Checked controls. @param d -
 * Finished section. @returns Open or internally linked analytic sweeps.
 * There is deliberately no private rail interpolator or alternate path fit. */
function alignments(position: RailPlacement, p: RailParameters, d: Section) {
  const { origin = [0, 0, 0], heading = 0 } = position;
  if (
    !Array.isArray(origin) ||
    Number(origin.length) !== 3 ||
    !origin.every((v) => Number.isFinite(v) && Math.abs(v) <= 256) ||
    !Number.isFinite(heading) ||
    Math.abs(heading) > 36000
  )
    throw new RangeError("Rail placement requires a finite local frame within 256 m");
  const { length, bend, bank, easing, rise, angle, spacing } = p;
  const straight: RoutePath = { origin, heading, length };
  const base = routeFrame(straight, 0);
  const along = (x: number, z: number) => shift(offset(base, x), base.forward, z);
  const runs: RailRun[] = [];
  const ends = ["start", "end"] as const;
  const add = (
    id: string,
    path: RoutePath,
    exposed: RailRun["exposed"],
    yieldTo: readonly number[] = [],
  ) => {
    const check = checkPath(path, d.width / 2);
    if (!check.ok) throw new RangeError(check.reason);
    // Ensure that neighbouring sleepers, including those on the shortened
    // inside of a curve, cannot stack. The outer spacing is centre-fitted;
    // the bound uses the smallest pitch after rounding to whole bays.
    const turn = Math.abs(((path.bend ?? 0) * Math.PI) / 180);
    const bays = Math.max(1, Math.round(path.length / p.pitch));
    const inner = (path.length - turn * d.tieHalf) / bays;
    if (inner <= p.sleeperWidth + 0.006) throw new RangeError("Sleeper width exceeds inside pitch");
    runs.push({ id, path, exposed, yieldTo });
  };
  if (
    p.infill > 0 &&
    (p.layout !== "line" || bend || rise || bank || p.infill > length - 1 || p.infill < p.plank)
  )
    throw new RangeError(
      "Crossing boards need a level straight run, at least one plank and clear ends",
    );
  if (p.layout === "line") {
    // The peak derivative of the blended profile is 1+easing/2 at midspan.
    if (Math.abs(rise) * (1 + easing / 2) > length * 0.3)
      throw new RangeError("Grade exceeds this static alignment envelope");
    add("main", { ...straight, bend, bank, easing, rise }, ends);
    return { base, runs };
  }
  // A flat switch plate makes all intersecting heads share one height.
  // Never flatten a specified gradient to make a junction appear feasible.
  if (p.trestle) throw new RangeError("Build a separate bridge span between junctions");
  if (bend || rise || bank)
    throw new RangeError("Use a level straight junction between graded spans");
  add("main", straight, ends);
  if (p.layout === "crossover") {
    if (Math.abs(spacing) < d.width + 0.02 || Math.abs(spacing) >= 0.8 * length)
      throw new RangeError("Crossover needs separated parallel beds and room for the S turn");
    add("second", { ...straight, origin: along(spacing, 0) }, ends);
    // Two opposite arcs have common tangent at the chord midpoint. The
    // chord angle of a circular sweep is exactly half its total rotation.
    const turn = 2 * Math.atan2(spacing, length);
    const arcLength = (Math.hypot(length, spacing) * turn) / (4 * Math.sin(turn / 2));
    const first = { origin, heading, bend: (turn * 180) / Math.PI, length: arcLength };
    add("lead", first, [], [0, spacing]);
    const heel = routeFrame(first, 1);
    const second = {
      origin: heel.center,
      heading: heading + first.bend,
      bend: -first.bend,
      length: arcLength,
    };
    if (Math.hypot(...sub(routeFrame(second, 1).center, along(spacing, length))) > 1e-7)
      throw new RangeError("Crossover arc failed to land");
    add("return", second, [], [0, spacing]);
  } else {
    const theta = (angle * Math.PI) / 180;
    if (Math.abs(angle) < 5) throw new RangeError("A branch needs a nonzero crossing angle");
    if (p.layout === "turnout") {
      if (Math.abs(angle) > 65) throw new RangeError("Use successive arcs after the turnout");
      const x = length * Math.tan(theta / 2);
      if (Math.abs(x) <= d.width + 0.05)
        throw new RangeError("Diverging bed is not clear at the exit");
      add(
        "branch",
        { ...straight, length: (length * theta) / Math.sin(theta), bend: angle },
        ["end"],
        [0],
      );
    } else {
      // Rotate BOTH ends of a second line around the common midpoint.
      const x = (length * Math.sin(theta)) / 2;
      if (Math.abs(x) <= d.width + 0.05)
        throw new RangeError("Crossing surfaces would reach a landing");
      add(
        "cross",
        {
          origin: along(-x, (length * (1 - Math.cos(theta))) / 2),
          heading: heading + angle,
          length,
        },
        ends,
        [0],
      );
    }
  }
  return { base, runs };
}
/** @param edits - Partial dimensional intent. @param position - Local frame.
 * @returns Resolved section, common sweeps, plus paired running and support
 * ports. They are ordinary data, not a claim of simulation or placement. */
export function planRail(edits: Partial<RailParameters> = {}, position: RailPlacement = {}) {
  const p = railParameters(edits),
    d = dimensions(p);
  if (p.chamfer >= p.sleeperHeight * 0.8) throw new RangeError("Bevel would remove a sleeper end");
  if (p.overhang < ((p.footRatio - 1) * p.headWidth) / 2 + 0.07)
    throw new RangeError("Fasteners would overhang the sleeper");
  const { base, runs } = alignments(position, p, d);
  const ports: RoutePort[] = [];
  const profile = {
    gauge: p.gauge,
    headWidth: p.headWidth,
    railHeight: p.railHeight,
    sleeperHeight: p.sleeperHeight,
    bedDepth: p.bedDepth,
    batter: p.batter,
  };
  for (const run of runs) {
    for (const end of run.exposed) {
      const id = run.id + "." + end;
      const socket = routePort(run.path, end, d.width, "rail", id, profile);
      const { right, forward, up, width } = socket;
      ports.push(socket, {
        id: id + ".deck",
        surface: "deck",
        center: offset(socket, 0, -d.depth),
        right,
        forward,
        up,
        width,
      });
    }
  }
  return { p, d, runs, base, ports };
}
export type RailPlan = ReturnType<typeof planRail>;
/** @param edits - Partial intent. @param position - Local frame. @returns
 * Checked external rail and underlying deck frames without materialising a mesh. */
export const railPorts = (edits: Partial<RailParameters> = {}, position: RailPlacement = {}) =>
  planRail(edits, position).ports;
/** @param base - Through road plane. @param vertex - Position on a secondary
 * alignment. @returns Signed transverse station in the common junction plane. */
export const lateral = (base: RouteFrame, vertex: Point) =>
  dot(sub(vertex, base.center), base.right);
