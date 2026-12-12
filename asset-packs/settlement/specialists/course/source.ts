import type { GenerationIR, Vec2 } from "@scenurgy/contracts";
import type { SiteRequest } from "../../site/model";
import { address } from "../../site/lattice";
import { call } from "../site/local-rules";
import { projectRegions } from "../site/regional";
import { ensure, Survey, type ProjectionBudget } from "../site/survey";

/** Movement from one actual access point to another. first and last are inclusive,
 * zero-based AUTHORED vertex indexes. Decreasing order means reverse travel.
 * Neither "paint this line" nor "connect these roles" implies this demand. */
export interface CoursePassage {
  readonly from: string;
  readonly to: string;
  /** Exact shape key in the admitted command, not a display label. */
  readonly course: string;
  readonly first: number;
  readonly last: number;
  /** If present the specified slice itself must include BOTH measured dry landings. */
  readonly crossing?: string;
  /** Site currently represents only one running surface per station. */
  readonly level?: "site" | "upper" | "lower";
}

/** @param a - First station. @param b - Second station.
 * @returns Undirected edge identity under the 48 × 48 survey cap. */
function edge(a: number, b: number) {
  return Math.min(a, b) * 2304 + Math.max(a, b);
}

/** Recover direction from each *individual* projected segment. The Survey DDA visits
 * stations in canonical endpoint order so that reversing a stroke cannot change the
 * selected side of a corner tie. Iterating the merged paint map instead loses turns,
 * shared vertices and accidental retracing.
 * @param vertices - Admitted metric path. @param request - Exact grid.
 * @param budget - One charge across all referenced strokes.
 * @returns Ordered row-major stations and the original handles in that order. */
function project(vertices: readonly Vec2[], request: SiteRequest, budget: ProjectionBudget) {
  ensure(vertices.length >= 2 && vertices.length <= 64, "BudgetExceeded");
  const stations: number[] = [],
    offsets = [0];
  for (let i = 1; i < vertices.length; i++) {
    const a = vertices[i - 1],
      b = vertices[i];
    ensure(a && b);
    const survey = new Survey(request.size, request.cellSize, budget);
    survey.course({ kind: "path", vertices: [a, b] }, "road");
    const segment = Array.from(survey.samples.values(), (s) => address(...s.at, request.size));
    if (a[0] > b[0] || (a[0] === b[0] && a[1] > b[1])) segment.reverse();
    ensure(segment.length > 1);
    if (i > 1) ensure(segment.shift() === stations.at(-1));
    stations.push(...segment);
    offsets.push(stations.length - 1);
  }
  return { stations, offsets };
}

/** @param goal - Explicit movement. @param ir - Original admitted source.
 * @param request - Projected request from that source.
 * @returns The literal ordered slice. Reject an aliased edge: the one-bit paint field
 * cannot identify which of two coincident authored routes was actually followed. A
 * transverse intersection at just one station, on the other hand, is unambiguous. */
export function directedSlice(goal: CoursePassage, ir: GenerationIR, request: SiteRequest) {
  ensure(goal.level === undefined || goal.level === "site");
  ensure(
    goal.from !== goal.to &&
      Number.isInteger(goal.first) &&
      Number.isInteger(goal.last) &&
      goal.first !== goal.last,
  );
  ensure(ir.constraints.length <= 512, "BudgetExceeded");
  ensure(request.samples.length <= 48 * 48 * 7 && request.links.length <= 8192, "BudgetExceeded");
  const calls = ir.constraints.map(call);
  let spacing: number | undefined;
  const roads = new Set<string>();
  let linked = false;
  const pair = (a: string, b: string) =>
    (a === goal.from && b === goal.to) || (b === goal.from && a === goal.to);
  for (const { op, args } of calls) {
    const [a, b, c] = args;
    if (op === "site:resolution") {
      ensure(
        a?.kind === "literal" &&
          typeof a.value === "number" &&
          (spacing === undefined || spacing === a.value),
      );
      spacing = a.value;
    }
    if (op === "site:course" && b?.kind === "literal" && b.value === "road") {
      ensure(a?.kind === "shape");
      roads.add(a.shape);
    }
    if (
      (op === "site:connect" || op === "traverse:via" || op === "reach:via") &&
      a?.kind === "role" &&
      b?.kind === "role" &&
      !a.path.length &&
      !b.path.length &&
      pair(a.ref, b.ref) &&
      (goal.crossing === undefined
        ? op === "site:connect"
        : (op === "traverse:via" || op === "reach:via") &&
          c?.kind === "literal" &&
          c.value === goal.crossing)
    )
      linked = true;
    if (op === "site:network" && a?.kind === "shape" && goal.crossing === undefined) {
      const network = ir.shapes[a.shape];
      if (
        network?.kind === "graph" &&
        !network.directed &&
        network.edges.some((e) => pair(e.from, e.to))
      )
        linked = true;
    }
  }
  ensure(
    (spacing ?? 4) === request.cellSize &&
      projectRegions(ir, request.cellSize).size === request.size,
  );
  ensure(
    linked &&
      request.links.some(
        (l) => l.kind === "connect" && pair(l.from, l.to) && l.via === goal.crossing,
      ),
    "RejectedAssignment",
  );
  ensure(roads.has(goal.course), "RejectedAssignment");
  ensure(roads.size <= 16, "BudgetExceeded");
  const budget: ProjectionBudget = { remaining: 100_000, regions: new WeakMap() };
  const painted = new Set(
    request.samples
      .filter((s) => s.layer === "road" && s.value === 1)
      .map((s) => address(...s.at, request.size)),
  );
  const edges = new Map<number, number>();
  let slice: number[] | undefined;
  for (const id of roads) {
    const shape = ir.shapes[id];
    ensure(shape?.kind === "path");
    const { stations, offsets } = project(shape.vertices, request, budget);
    for (const [i, b] of stations.entries()) {
      ensure(painted.has(b), "RejectedAssignment");
      const a = stations[i - 1];
      if (a === undefined) continue;
      const key = edge(a, b);
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
    if (id !== goal.course) continue;
    const first = offsets[goal.first],
      last = offsets[goal.last];
    ensure(first !== undefined && last !== undefined);
    slice = stations.slice(Math.min(first, last), Math.max(first, last) + 1);
    if (first > last) slice.reverse();
  }
  ensure(slice && slice.length >= 2 && new Set(slice).size === slice.length);
  for (const [i, b] of slice.entries()) {
    const a = slice[i - 1];
    if (a !== undefined) ensure(edges.get(edge(a, b)) === 1);
  }
  return slice;
}
