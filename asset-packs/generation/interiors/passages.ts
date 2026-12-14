import {
  conflict,
  matchPassageEndpoint,
  slices,
  type Cell,
  type Run,
  type Socket,
} from "@scenurgy/levels-pack";
import type { Line, PageInput, XZ } from "../contracts";
import { finish, profile } from "./finish";
import {
  cut,
  EPS,
  fail,
  indoorLimits,
  reach,
  slab,
  within,
  type Chamber,
  type Passage,
} from "./geometry";

/** One design transaction, local to a single worker. Fitting the second end
 * of a run or testing an elbow must never corrupt a previously admitted room. */
export class Connections {
  readonly links: Passage[] = [];
  private attempts = 0;
  constructor(
    private readonly input: PageInput,
    readonly rooms: Chamber[],
  ) {}

  /** @param candidate - Provisional native room.
   * @returns False on any positive-volume overlap, including overhead stairs. */
  available(candidate: Cell) {
    const solid = slab(candidate);
    return (
      !this.rooms.some((r) => conflict(solid, slab(r.cell))) &&
      !this.links.some((link) => slices(link.run).some((box) => conflict(solid, box)))
    );
  }

  /** @param a - Source chamber. @param b - Target chamber.
   * @param source - Stroke identity (or generated occurrence).
   * @param path - Exact authored centreline, if present.
   * @returns True only after the actual cut edges, cross-section, stair rise,
   * earlier pins, passages and neighbouring volumes have all been checked. */
  connect(
    a: Chamber,
    b: Chamber,
    source: string,
    path?: { line: Line; start: XZ; end: XZ },
  ): boolean {
    this.input.signal?.throwIfAborted();
    if (++this.attempts > 1536 || this.links.length >= indoorLimits.runs)
      fail(source, "Interior passage work limit reached", "budget");
    const start = path?.start ?? a.point,
      end = path?.end ?? b.point;
    const dx = end.x - start.x,
      dz = end.z - start.z;
    if (a === b || Math.hypot(dx, dz) < EPS) return false;
    // Levels measures yaw from +X to +Z, whereas the renderer points +Z
    // forward. Keep this conversion at the native construction boundary.
    const yaw = Math.atan2(dz, dx);
    const rock = a.kind === "cave" || b.kind === "cave";
    const width = path?.line.width ?? (rock ? 3.25 : 2.65);
    const height = path?.line.height ?? Math.min(2.85, a.cell.height - 0.33, b.cell.height - 0.33);
    if (
      width < 1.8 ||
      width > 10 ||
      height < 2.35 ||
      height > Math.min(a.cell.height, b.cell.height) - 0.23
    )
      return false;
    const id = "p" + String(this.links.length);
    const socket = (r: Chamber, o: XZ, heading: number): Socket => {
      const d = reach(r.cell.outline, o, heading, width);
      return {
        via: id,
        at: [o.x + d * Math.cos(heading), r.cell.at[1], o.z + d * Math.sin(heading)],
        width,
        height,
        profile: profile(r.context, r.kind === "cave"),
        yaw: heading,
      };
    };
    const A = socket(a, start, yaw),
      B = socket(b, end, yaw + Math.PI);
    const length = (B.at[0] - A.at[0]) * Math.cos(yaw) + (B.at[2] - A.at[2]) * Math.sin(yaw);
    const rise = B.at[1] - A.at[1],
      steps = Math.ceil(Math.abs(rise) / 0.18);
    // Inner tread and riser are physical constraints. A nominally connected
    // graph with a vertical cliff is not a traversable route.
    if (
      !Number.isFinite(length) ||
      length < Math.max(1.05, steps * 0.28) - EPS ||
      length > 120 ||
      steps > 100
    )
      return false;
    const left = cut(a.cell, A),
      right = cut(b.cell, B);
    if (
      !left ||
      !right ||
      a.pins.some((p) => !within(left.outline, p.at, 0.45)) ||
      b.pins.some((p) => !within(right.outline, p.at, 0.45))
    )
      return false;
    const mid = { x: (start.x + end.x) / 2, z: (start.z + end.z) / 2 };
    const context = { ...this.input.contextAt(mid, a.floor), ...path?.line.context };
    const run: Run = {
      id,
      from: a.id,
      to: b.id,
      a: A,
      b: B,
      turn: 0,
      length,
      steps,
      finish: finish(context, rock),
      door: rock ? "none" : (context.scifi ?? 0) > 0.5 ? "split" : "swing",
      open: true,
    };
    const reserve = slices(run);
    for (const r of this.rooms) {
      if (r === a || r === b) continue;
      const solid = slab(r.cell);
      if (reserve.some((s) => conflict(s, solid))) return false;
    }
    for (const link of this.links) {
      const p = link.run;
      const far = (axis: 0 | 2) =>
        Math.min(p.a.at[axis], p.b.at[axis]) - Math.max(A.at[axis], B.at[axis]) >
          width + p.a.width ||
        Math.min(A.at[axis], B.at[axis]) - Math.max(p.a.at[axis], p.b.at[axis]) > width + p.a.width;
      if (far(0) || far(2)) continue;
      if (slices(p).some((s) => reserve.some((other) => conflict(s, other)))) return false;
    }
    matchPassageEndpoint(A, run);
    matchPassageEndpoint(B, run);
    a.cell = left;
    b.cell = right;
    this.links.push({ run, context, source });
    return true;
  }

  /** @param a - Start. @param via - Provisional intermediate landing.
   * @param b - Target. @returns Both links or no state mutation. */
  elbow(a: Chamber, via: Chamber, b: Chamber) {
    if (!this.available(via.cell) || this.rooms.length >= indoorLimits.cells) return false;
    const before = a.cell;
    this.rooms.push(via);
    if (this.connect(a, via, via.source)) {
      if (this.connect(via, b, via.source)) return true;
      a.cell = before;
      this.links.pop();
    }
    this.rooms.pop();
    return false;
  }
}

/** @param lines - Director corridor strokes.
 * @returns Planar centreline segments split at actual same-floor crossings.
 * Artist-authored vertices remain unchanged. A projected crossing on another
 * storey cannot silently manufacture a ramp. */
export function branches(lines: readonly Line[]) {
  const edges = lines.flatMap((line) =>
    line.points.slice(1).map((end, i) => {
      const start = line.points[i];
      if (!start) fail(line.id, "Broken corridor", "invalid");
      return { line, start, end, cuts: [0, 1] };
    }),
  );
  if (edges.length > indoorLimits.runs)
    fail(edges[0]?.line.id ?? "corridors", "Too many corridor segments", "budget");
  for (const [i, e] of edges.entries()) {
    for (const f of edges.slice(i + 1)) {
      if ((e.line.floor ?? 0) !== (f.line.floor ?? 0)) continue;
      const ax = e.end.x - e.start.x,
        az = e.end.z - e.start.z,
        bx = f.end.x - f.start.x,
        bz = f.end.z - f.start.z;
      const dx = f.start.x - e.start.x,
        dz = f.start.z - e.start.z,
        det = ax * bz - az * bx;
      if (Math.abs(det) < EPS) continue;
      const u = (dx * bz - dz * bx) / det,
        v = (dx * az - dz * ax) / det;
      if (u < -EPS || u > 1 + EPS || v < -EPS || v > 1 + EPS) continue;
      if (u > EPS && u < 1 - EPS) e.cuts.push(u);
      if (v > EPS && v < 1 - EPS) f.cuts.push(v);
    }
  }
  return edges.flatMap(({ line, start, end, cuts }) => {
    const ordered = cuts.sort((a, b) => a - b).filter((v, i, s) => v - (s[i - 1] ?? -1) > EPS);
    const at = (u: number) => ({
      x: start.x + (end.x - start.x) * u,
      z: start.z + (end.z - start.z) * u,
    });
    return ordered.slice(1).map((v, i) => ({ line, start: at(ordered[i] ?? 0), end: at(v) }));
  });
}
