import type { Issue, Surface, XZ } from "../contracts";
import { inBounds } from "../core";
import type { Run, SurveyInput } from "./district";
import { trim, station } from "./junction";
import { cut, distance, interpolate } from "./metric";
import { subdivide } from "./strokes";

/** @param input - Fixed service window, never the current rendering page.
 * @param surface - The same bank survey as the selected streetcar.
 * @param span - Inferred crossing only, never an authored boulevard.
 * @param streets - Retained dry streets and their fitted feeder legs.
 * @param drawing - Mandatory roads extended to their surviving local hubs.
 * @param taps - Exact stations admitted by the same avenue frontage pass.
 * @returns True only when both tram mouths already communicate over a
 * different, two-way road crossing of this river. A decorative stroke in
 * the distance or an isolated bridge to nowhere is not a motor detour. */
export function hasAlternate(
  input: SurveyInput,
  surface: Surface,
  span: Run,
  streets: readonly Run[],
  drawing: readonly Run[],
  taps: ReadonlyMap<Run, readonly number[]>,
) {
  if (!span.overRiver || span.throughTruss || !drawing.length) return false;
  const rivers = input.map.features.filter(
    (f) =>
      f.kind === "line" &&
      f.role === "river" &&
      f.points.some((p, i) => i > 0 && cut(span.a, span.b, f.points[i - 1] ?? p, p)),
  );
  const river = rivers[0];
  if (rivers.length !== 1 || river?.kind !== "line") return false;
  const roads = new Set(
    input.map.features.flatMap((f) =>
      f.kind === "line" && f.role === "road" && !f.id.startsWith("~auto:") ? [f.id] : [],
    ),
  );
  if (!roads.size) return false;
  const issues: Issue[] = [];
  const hard = subdivide(input, drawing, issues, taps);
  if (issues.length) return false;
  const edges = [...streets, ...hard];
  const nodes = trim([...edges, span]);
  const radius = (p: XZ) => nodes.get(station(p))?.radius ?? 0;
  if ([span.a, span.b].some((p) => (nodes.get(station(p))?.arms.length ?? 0) < 3)) return false;
  const graph = new Map<string, string[]>();
  const reserve: Run[] = [];
  const center = interpolate(span.a, span.b, 0.5);
  for (const e of edges) {
    if (e.use || e.width < 6.4 || e.overRiver || (e.hard && !roads.has(e.source))) continue;
    if (!inBounds(input.bounds, e.a) || !inBounds(input.bounds, e.b)) continue;
    const len = distance(e.a, e.b);
    if (len - radius(e.a) - radius(e.b) < 2.01) continue;
    if (e.hard) {
      const crossings = river.points.flatMap((p, i) => {
        const a = river.points[i - 1];
        if (!a) return [];
        const hit = cut(e.a, e.b, a, p);
        return hit ? [interpolate(e.a, e.b, hit.t)] : [];
      });
      if (crossings.length) {
        const at = crossings[0];
        if (
          at &&
          e.width >= 9.6 &&
          crossings.length === 1 &&
          distance(at, center) >= 260 &&
          distance(at, center) <= 620 &&
          surface.wetDistance(at) < 0 &&
          [e.a, e.b].every((p) => surface.wetDistance(p) > radius(p) + 17)
        )
          reserve.push(e);
        continue;
      }
      // Do not borrow a second wet crossing to reach the first one.
      if ([e.a, e.b, interpolate(e.a, e.b, 0.5)].some((p) => surface.wetDistance(p) < e.radius + 3))
        continue;
    }
    for (const [p, q] of [
      [e.a, e.b],
      [e.b, e.a],
    ] as const) {
      const id = station(p);
      const row = graph.get(id) ?? [];
      row.push(station(q));
      graph.set(id, row);
    }
  }
  if (!reserve.length) return false;
  const connected = (from: XZ) => {
    const seen = new Set([station(from)]);
    for (const id of seen) for (const next of graph.get(id) ?? []) seen.add(next);
    return (p: XZ) => seen.has(station(p));
  };
  const west = connected(span.a),
    east = connected(span.b);
  return reserve.some((e) => (west(e.a) && east(e.b)) || (west(e.b) && east(e.a)));
}
