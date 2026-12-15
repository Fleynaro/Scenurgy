import type { Bounds, Issue, VectorMap, XZ } from "../contracts";
import { dice } from "../core";
import type { Run } from "./district";
import { distance, hits, interpolate, relative } from "./metric";
import { station } from "./strokes";
import type { TramCourse } from "./types";

/** Distance from the original line start, not from the clipped owner.
 * A later crossing may cut a road in two but must not restart its climb. */
interface Approach {
  readonly id: string;
  readonly start: number;
  readonly length: number;
  readonly width: number;
  readonly height: number;
}

/** @param map - Fully admitted sources with original polylines.
 * @param drawing - Only original strokes, not optional last-mile connectors.
 * @param runs - Edges split by incident streets, before physical setback.
 * @param area - Visibility window. @param issues - Explicit refusals.
 * @returns Transit associated with the same roads that reserve urban ground.
 * Automatic streetcars serve one collector family on either side of a
 * large core. No service follows a slip, an isolated block or a wet bank. */
export function tramPlan(
  map: VectorMap,
  drawing: readonly Run[],
  runs: readonly Run[],
  area: Bounds,
  issues: Issue[],
) {
  const plan = new Map<Run, Approach>();
  const authored = new Map<string, Map<string, Approach>>();
  for (const line of map.features) {
    if (line.kind !== "line" || line.role !== "tram") continue;
    const length = line.points.reduce((s, p, i) => s + distance(p, line.points[i - 1] ?? p), 0);
    const height = line.height ?? 0;
    const anchors = new Map<string, Approach>();
    let start = 0;
    for (const [i, p] of line.points.entries()) {
      start += distance(p, line.points[i - 1] ?? p);
      anchors.set(station(p), {
        id: line.id,
        start,
        length,
        height,
        width: line.width ?? (height ? 20 : 12),
      });
    }
    if (height > 0 && length < 40 * height + 40) {
      issues.push({
        code: "unsupported",
        source: line.id,
        message:
          "Raised tram line needs two graded approaches (20 times the rise each) and a 40 m deck.",
      });
      continue;
    }
    authored.set(line.id, anchors);
  }
  const originals = new Set(drawing.map((r) => r.id));
  const candidates = new Map<Run, Approach>();
  const count = new Map<string, number>();
  for (const run of runs) {
    const d = run.district,
      base = run.baseline;
    if (base && originals.has(base.id)) {
      const approach = authored.get(run.source)?.get(station(base.a));
      if (approach) plan.set(run, approach);
      continue;
    }
    if (
      !d ||
      d.pitch < 60 ||
      d.radius < 410 ||
      d.density < 0.65 ||
      run.width < 10.6 ||
      run.socket ||
      (d.zone.context?.era ?? map.context?.era) === "medieval"
    )
      continue;
    const alongNorth = dice(map.seed, d.zone.id + ":tram-axis") < 0.5;
    const axis = (p: XZ) => {
      const local = relative(d.center, d.yaw, p);
      return (alongNorth ? local.x : local.z) / d.pitch;
    };
    // The exchange expands north/south station spacing by up to half a
    // block. Exact rounding by pitch could silently drop the outer section.
    const near = axis(run.a),
      far = axis(run.b);
    const row = 4 * Math.sign(near);
    if (Math.abs(near - row) > 0.75 || Math.abs(far - near) > 0.44 || row === 0) continue;
    const local = relative(d.center, d.yaw, run.a);
    const id = d.zone.id + ":tram:" + String(row);
    candidates.set(run, {
      id,
      // Preserve the block's longitudinal address. A zero phase on each
      // clipped arm would install another stop at every intersection.
      start: alongNorth ? local.z : local.x,
      width: run.width,
      length: distance(run.a, run.b),
      height: 0,
    });
    for (const p of [run.a, run.b]) {
      const key = station(p);
      count.set(key, 1 + (count.get(key) ?? 0));
    }
  }
  for (const [run, trip] of candidates) {
    if (!hits(area, run)) continue;
    if ([run.a, run.b].some((p) => (count.get(station(p)) ?? 0) > 1)) plan.set(run, trip);
  }
  return plan;
}

/** @param track - Line station and metre controls. @param first - Start
 * chainage measured along the whole authored chord. @param last - End.
 * @returns A straight, local-metre segment before provider projection. */
export function spanCourse(track: Approach, first: number, last: number): TramCourse {
  return {
    ...track,
    start: track.start + first,
    end: track.start + last,
    a: { x: 0, z: (first - last) / 2 },
    b: { x: 0, z: (last - first) / 2 },
  };
}

/** @param track - Whole corridor elevation prescription.
 * @param s - Metres from original line origin. @returns Cubic-eased
 * height; 1.5 times rise over 20 rises bounds the tangent to 7.5%.
 * The first and last 20 m remain level for curbside platforms. */
export function tramHeight(track: Pick<TramCourse, "length" | "height">, s: number) {
  if (!track.height) return 0;
  const t = Math.min(1, Math.max(0, (Math.min(s, track.length - s) - 20) / (20 * track.height)));
  return track.height * t * t * (3 - 2 * t);
}

/** @param plan - Transit membership. @param arms - Surveyed radial legs.
 * @param mouths - Their trimmed endpoints relative to the hub, in arm order.
 * @param p - World centre of the road intersection. @param issues - Invalid crossings.
 * @returns The same track gauge and terminal tangents as the approach spans.
 * A quadratic from trimmed socket to trimmed socket bends through the
 * junction; the radial origin controls its tangent but isn't a hard kink. */
export function hubCourses(
  plan: ReturnType<typeof tramPlan>,
  arms: readonly { run: Run }[],
  mouths: readonly XZ[],
  p: XZ,
  issues: Issue[],
) {
  const pairs = new Map<
    string,
    { mouth: XZ; chain: number; track: Approach; incoming: boolean }[]
  >();
  for (const [i, { run }] of arms.entries()) {
    const track = plan.get(run),
      mouth = mouths[i];
    if (!track || !mouth) continue;
    const incoming = station(p) === station(run.b);
    const chain =
      track.start +
      distance(run.baseline?.a ?? run.a, p) +
      (incoming ? -1 : 1) * Math.hypot(mouth.x, mouth.z);
    const group = pairs.get(track.id) ?? [];
    group.push({ mouth, chain, track, incoming });
    pairs.set(track.id, group);
  }
  const result: TramCourse[] = [];
  for (const group of pairs.values()) {
    const a = group.find((arm) => arm.incoming) ?? group[0];
    if (!a) continue;
    const b = group.find((arm) => arm !== a);
    const track = a.track;
    const start = a.chain;
    const end = b?.chain ?? start + (a.incoming ? 1 : -1) * Math.hypot(a.mouth.x, a.mouth.z);
    const tip = b?.mouth ?? { x: 0, z: 0 };
    if (
      b &&
      a.mouth.x * tip.x + a.mouth.z * tip.z >
        -0.73 * Math.hypot(a.mouth.x, a.mouth.z) * Math.hypot(tip.x, tip.z)
    ) {
      issues.push({
        code: "unsupported",
        source: track.id,
        message: "Tram corner too tight. Add intermediate points to ease the bend.",
      });
      continue;
    }
    if (arms.length > 2 && track.height > 0) {
      const low = Math.min(tramHeight(track, start), tramHeight(track, end));
      const high = Math.max(tramHeight(track, start), tramHeight(track, end));
      // The lower street can carry overhead wires. Their full messenger
      // envelope must fit, not just the height of an ordinary road vehicle.
      const clearance = [...pairs.keys()].some((other) => other !== track.id) ? 6.4 : 5.55;
      if (high > 0 && low < clearance) {
        issues.push({
          code: "conflict",
          source: track.id,
          message:
            "Tram climb obstructs cross-street headroom; move the junction to the level section.",
        });
        continue;
      }
    }
    result.push({ ...track, a: a.mouth, b: tip, start, end, hub: true, ...(b && { bend: true }) });
  }
  if (result.filter((track) => track.height > 0).length > 1)
    issues.push({
      code: "conflict",
      message: "Two elevated tram decks cannot share one crossing.",
    });
  return result;
}

/** @param track - Trimmed local course. @param t - Fraction from start to end.
 * @returns Datum and lateral right vector. Shoulders, rails and horizon use
 * one sampled frame so a shift of LOD cannot change track position. */
export function tramFrame(track: TramCourse, t: number) {
  const { a, b, bend } = track;
  const p = bend
    ? { x: a.x * (1 - t) ** 2 + b.x * t * t, z: a.z * (1 - t) ** 2 + b.z * t * t }
    : interpolate(a, b, t);
  const dx = bend ? b.x * t - a.x * (1 - t) : b.x - a.x,
    dz = bend ? b.z * t - a.z * (1 - t) : b.z - a.z;
  const n = Math.hypot(dx, dz);
  const y = tramHeight(track, track.start + (track.end - track.start) * t);
  return { ...p, y, rx: dz / n, rz: -dx / n };
}
