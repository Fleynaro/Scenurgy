import type { Bounds, Issue, Reservation, Surface, XZ } from "../contracts";
import { inBounds } from "../core";
import { expand, touches } from "../core/spatial";
import { districts, roadY, type Run, type SurveyInput } from "./district";
import { address, distance, heading, hits, interpolate, offset, relative, sweep } from "./metric";
import { station, stitch, strokes, subdivide, turn } from "./strokes";
import type { RoadPiece, RouteSpec, StreetLink, Sweep } from "./types";

interface Arm {
  run: Run;
  toward: XZ;
  angle: number;
}
interface Junction {
  p: XZ;
  arms: Arm[];
  radius: number;
}

/** @param runs - Street graph. @returns Required radial cuts. Compute the
 * setback from the actual included angle and wider of the incident spans;
 * a right-angle assumption leaves a wedge unpaved at diagonal mouths. */
function trim(runs: readonly Run[]) {
  const nodes = new Map<string, Junction>();
  for (const run of runs) {
    for (const [p, toward] of [
      [run.a, run.b],
      [run.b, run.a],
    ] as const) {
      const id = station(p);
      const n: Junction = nodes.get(id) ?? { p, arms: [], radius: 0 };
      n.arms.push({ run, toward, angle: heading(p, toward) });
      nodes.set(id, n);
    }
  }
  for (const n of nodes.values()) {
    if (n.arms.length < 2) continue;
    let gap = Math.PI / 2;
    for (const a of n.arms)
      for (const b of n.arms) if (a !== b) gap = Math.min(gap, turn(a.angle, b.angle));
    if (
      n.arms.length === 2 &&
      turn(n.arms[0]?.angle ?? 0, n.arms[1]?.angle ?? 0) > Math.PI - 1e-7 &&
      n.arms[0]?.run.width === n.arms[1]?.run.width
    )
      continue;
    n.radius = Math.max(...n.arms.map((a) => a.run.radius)) / Math.tan(gap / 2) + 4.1;
  }
  return nodes;
}

/** @param a - Start. @param b - End. @param surface - Signed shore.
 * @returns Whether the centre line actually crosses the wet area. Testing
 * the full envelope would invent a bridge alongside a bank. */
function wet(a: XZ, b: XZ, surface: Surface) {
  const len = distance(a, b);
  if (surface.wetDistance(interpolate(a, b, 0.5)) > len / 2) return false;
  const n = Math.ceil(len / 1.5);
  for (let i = 0; i <= n; i++)
    if (surface.wetDistance(interpolate(a, b, i / n)) < -0.001) return true;
  return false;
}

/** @param run - Road classification. @param bridge - Length on structure, 0 for grade.
 * @returns Cross-section stock with metre-scale bearing pitch, fixed on
 * the same bed datum even if a bank interrupts one of the end approaches. */
function section(run: Run, bridge: number) {
  return {
    width: run.width,
    ...(run.use && { use: run.use }),
    ...(bridge > 0 && { deck: { piers: Math.min(5, Math.floor(bridge / 21)), baseY: -16 } }),
  };
}

/** @param run - Active straight edge. @param nodes - Incident junction trims.
 * @param surface - Hydrology query. @param area - Visibility extent.
 * @param issues - Disconnected mandatory stroke diagnostics.
 * @returns Localized intervals. The count derives from the full, uncut
 * segment. Dot-project only this page into its interval series: no march
 * from the world origin, nor one iteration per kilometre of distant line. */
function runsFor(
  run: Run,
  nodes: Map<string, Junction>,
  surface: Surface,
  area: Bounds,
  issues: Issue[],
) {
  const out: RoadPiece[] = [];
  const len = distance(run.a, run.b);
  const start = nodes.get(station(run.a))?.radius ?? 0,
    end = nodes.get(station(run.b))?.radius ?? 0;
  if (len - start - end < 2) {
    if (hits(area, run))
      issues.push({
        code: "unsupported",
        source: run.source,
        bounds: run.bounds,
        message:
          "No physical room between road junctions; lengthen the segment or separate the strokes.",
      });
    return out;
  }
  const yaw = heading(run.a, run.b);
  const count = Math.ceil((len - start - end) / 112);
  const unit = (len - start - end) / count;
  const pos = relative(run.a, yaw, interpolate(area.min, area.max, 0.5)).z - start;
  const reach = distance(area.min, area.max) / 2 + run.radius + 1;
  const lo = Math.max(0, Math.floor((pos - reach) / unit)),
    hi = Math.min(count - 1, Math.floor((pos + reach) / unit));
  for (let i = lo; i <= hi; i++) {
    const left = start + i * unit,
      right = left + unit;
    const at = (s: number) => interpolate(run.a, run.b, s / len);
    const a = at(left),
      b = at(right);
    if (!hits(area, sweep(a, b, run.radius + 0.5))) continue;
    // Continue deck stock into both dry banks by a bounded amount. The
    // outward look-through does not infer any water beyond the source end.
    const elevated =
      run.hard && wet(at(Math.max(0, left - 16)), at(Math.min(len, right + 16)), surface);
    const route: RouteSpec = {
      nodes: [
        { x: 0, y: 0, z: -unit / 2 },
        { x: 0, y: 0, z: unit / 2 },
      ],
      links: [{ from: 0, to: 1, ...section(run, elevated ? unit : 0) }],
    };
    out.push({
      source: run.source,
      id: address(run.id, i),
      classId: elevated ? "bridge" : "road",
      at: { ...interpolate(a, b, 0.5), y: roadY },
      yaw,
      route,
    });
  }
  return out;
}

/** @param point - Local hub. @param surface - Hydrology profile.
 * @returns The actual native road mouth geometry between the cut intervals. */
function hub(point: Junction, surface: Surface): RoadPiece {
  const { p, radius, arms } = point;
  const first = arms[0];
  if (!first) throw new Error("No incident street");
  const yaw = first.angle;
  const water = surface.wetDistance(p) < 0;
  const nodes: RouteSpec["nodes"][number][] = [
    { x: 0, y: 0, z: 0, ...(water && { supportY: -16 }) },
  ];
  const links: StreetLink[] = [];
  for (const { angle, run } of arms) {
    const v = offset({ x: 0, z: 0 }, angle - yaw, 0, radius);
    links.push({ from: 0, to: nodes.length, ...section(run, water ? radius : 0) });
    nodes.push({ ...v, y: 0 });
  }
  return {
    source: first.run.source,
    id: address("hub", station(p)),
    classId: "junction",
    at: { ...p, y: roadY },
    yaw,
    route: { nodes, links },
  };
}

/** @param piece - Local route. @returns Sweep intervals at most 9 m long.
 * Bends are sampled from a circular arc, not its chord. Adding the chord
 * error to each radius conservatively covers the true outer edge. */
export function intervals(piece: RoadPiece): Sweep[] {
  const result: Sweep[] = [];
  for (const edge of piece.route.links) {
    const a = piece.route.nodes[edge.from],
      b = piece.route.nodes[edge.to];
    if (!a || !b) throw new Error("Unresolved network port");
    const angle = ((edge.bend ?? 0) * Math.PI) / 180,
      chord = distance(a, b);
    const n = Math.ceil(chord / 9);
    const radius = angle ? chord / (2 * Math.sin(angle / 2)) : 0;
    const start = heading(a, b) - angle / 2;
    function sample(t: number) {
      if (!a || !b) throw new Error("Missing station");
      const v = angle
        ? offset(a, start, radius * (1 - Math.cos(angle * t)), radius * Math.sin(angle * t))
        : interpolate(a, b, t);
      return offset(piece.at, piece.yaw, v.x, v.z);
    }
    let prev = sample(0);
    const reach =
      edge.width / 2 +
      Math.abs(radius) * (1 - Math.cos(angle / (2 * n))) +
      (edge.deck ? 0.25 : 0.12);
    for (let i = 1; i <= n; i++) {
      const p = sample(i / n);
      result.push(sweep(prev, p, reach));
      prev = p;
    }
  }
  return result;
}

/** @param input - Page-local map and exact obstacle set. @param surface - Shared bed.
 * @returns Local land partition, retained street frontages, and complete
 * native route requests. Owners and their immediate neighbours use precisely
 * the same topology. No mesh buffers are allocated during this stage. */
export function streets(input: SurveyInput, surface: Surface) {
  const issues: Issue[] = [];
  const drawing = strokes(input);
  const { towns, runs, exchanges } = districts(input, surface, drawing);
  const { linked, kept } = stitch(drawing, towns, runs, input, surface);
  const edges = [...subdivide(input, linked, issues), ...kept];
  const nodes = trim(edges);
  const area = expand(input.bounds, 80);
  const pieces: RoadPiece[] = [...exchanges];
  for (const n of nodes.values()) {
    if (n.radius > 0 && n.radius < 110 && inBounds(expand(area, n.radius + 15), n.p))
      pieces.push(hub(n, surface));
  }
  for (const edge of edges)
    if (hits(area, edge)) pieces.push(...runsFor(edge, nodes, surface, area, issues));
  if (pieces.length > 640) throw new RangeError("Active street work exceeds the page budget");
  const paved = pieces.flatMap((piece) =>
    intervals(piece)
      .filter((run) => touches(run.bounds, area))
      .map((run) => ({ id: piece.id, run })),
  );
  return { towns, kept, pieces, issues, paved };
}

/** @param input - Bounded page atmosphere and obstacles. @param surface - Wet query.
 * @param options - Hard pins check the drawing only; optional quotas can seek
 * an unoccupied slot between inferred streets. @returns Per-interval bounds. */
export function streetReservations(
  input: SurveyInput,
  surface: Surface,
  options: { authoredOnly?: boolean } = {},
): readonly Reservation[] {
  if (!options.authoredOnly)
    return streets(input, surface).paved.map(({ id, run }) => ({ id, bounds: run.bounds }));
  const out: Reservation[] = [];
  for (const run of strokes(input)) {
    if (run.source.startsWith("~auto:")) continue;
    const len = distance(run.a, run.b),
      n = Math.ceil(len / 6);
    const at = relative(
      run.a,
      heading(run.a, run.b),
      interpolate(input.bounds.min, input.bounds.max, 0.5),
    ).z;
    const reach = distance(input.bounds.min, input.bounds.max) / 2 + 80;
    const hi = Math.min(n - 1, Math.floor(((at + reach) * n) / len));
    for (let i = Math.max(0, Math.floor(((at - reach) * n) / len)); i <= hi; i++) {
      const seg = sweep(
        interpolate(run.a, run.b, i / n),
        interpolate(run.a, run.b, (i + 1) / n),
        run.radius,
      );
      out.push({ id: run.id, bounds: seg.bounds });
    }
  }
  return out;
}
