import type { XZ, XYZ } from "../../contracts";
import { pointInPolygon } from "../../core";
import { cut, distance, heading, interpolate, offset, sweep } from "../metric";
import { edges, refuse } from "./survey";
import type { Belt, Crossing, FortifiedInput, Passage } from "./types";

export interface RoadLeg {
  a: XZ;
  b: XZ;
  start: number;
  end: number;
  yaw: number;
}
export interface GateStation {
  edge: number;
  at: XZ;
  leg: RoadLeg;
  chainage: number;
  /** Source length through the gate, between its two actual portal planes. */
  length: number;
}
export function stations(input: FortifiedInput) {
  const { points, width } = input.road;
  if (
    !Number.isFinite(width) ||
    width < 2.5 ||
    width > 6.35 ||
    points.length < 2 ||
    points.length > 33 ||
    points.some(
      (p) => !Number.isFinite(p.x + p.z) || Math.max(Math.abs(p.x), Math.abs(p.z)) > 1_048_576,
    )
  )
    refuse(
      input,
      "approach",
      "An existing narrow public road with finite source knots is required",
    );
  let s = 0;
  const route: RoadLeg[] = [];
  for (const [i, b] of points.entries()) {
    const a = points[i - 1];
    if (!a) continue;
    const len = distance(a, b);
    if (len < 1) refuse(input, "approach", "The source road has a collapsed leg", undefined, b);
    const yaw = heading(a, b),
      last = route.at(-1);
    if (
      last &&
      Math.abs(Math.sin(yaw - last.yaw)) < 1e-8 &&
      Math.cos(yaw - last.yaw) > 0 &&
      distance(last.a, b) > len
    ) {
      route[route.length - 1] = { ...last, b, end: s + len };
    } else route.push({ a, b, yaw, start: s, end: s + len });
    s += len;
  }
  if (s > 1750)
    refuse(input, "approach", "Limit the approach to its useful exterior and town links");
  return route;
}
export function gateStation(
  input: FortifiedInput,
  belt: Belt,
  ring: readonly XZ[],
  road: readonly RoadLeg[],
) {
  const part = edges(ring);
  const found: GateStation[] = [];
  for (const [edge, [a, b]] of part.entries()) {
    for (const leg of road) {
      const hit = cut(leg.a, leg.b, a, b);
      if (!hit) continue;
      const at = interpolate(leg.a, leg.b, hit.t);
      const chainage = leg.start + hit.t * (leg.end - leg.start);
      found.push({ edge, at, leg, chainage, length: belt === "outer" ? 8 : 9.6 });
    }
  }
  const s = found[0];
  if (found.length !== 1 || !s)
    refuse(input, "approach", "The public route must cross each belt exactly once", belt);
  const edge = part[s.edge];
  if (!edge) refuse(input, "approach", "Missing gate bearing", belt, s.at);
  const [a, b] = edge;
  // The stock gate is truly perpendicular to its connected walls. Do
  // not silently rotate or straighten the user's carriageway to fit it.
  if (Math.abs(Math.cos(heading(a, b) - s.leg.yaw)) > 1e-6)
    refuse(
      input,
      "approach",
      "Gate approach is skew to its wall; supply a square crossing",
      belt,
      s.at,
    );
  if (
    Math.min(s.chainage - s.leg.start, s.leg.end - s.chainage) < s.length * 0.5 + 1.7 ||
    Math.min(distance(a, s.at), distance(b, s.at)) < 27
  )
    refuse(
      input,
      "clearance",
      "A gate needs a continuous straight throat and enough room for both wall joins",
      belt,
      s.at,
    );
  return s;
}
export const roadY = (input: FortifiedInput, p: XZ) => input.roadY?.(p) ?? input.groundAt(p) + 0.08;
export function passage(
  input: FortifiedInput,
  road: readonly RoadLeg[],
  crossings: readonly Crossing[],
  outer: readonly XZ[],
  inner: readonly XZ[],
): Passage {
  const begin = road[0],
    end = road.at(-1),
    a = crossings[0],
    b = crossings[1];
  if (
    !begin ||
    !end ||
    !a ||
    !b ||
    pointInPolygon(begin.a, outer) ||
    !pointInPolygon(end.b, inner) ||
    a.belt !== "outer" ||
    b.belt !== "inner" ||
    b.interval[0] - a.interval[1] < 9
  )
    refuse(
      input,
      "approach",
      "Road must enter from outside, pass the outer threshold and reach the inner town",
    );
  const measurements = new Map<number, XYZ>([[0, { ...begin.a, y: roadY(input, begin.a) }]]);
  const bounds: Passage["protectedAccess"][number][] = [];
  for (const leg of road) {
    measurements.set(leg.end, { ...leg.b, y: roadY(input, leg.b) });
    const pieces = Math.ceil((leg.end - leg.start) / 6);
    for (let i = 0; i < pieces; i++)
      bounds.push(
        sweep(
          interpolate(leg.a, leg.b, i / pieces),
          interpolate(leg.a, leg.b, (i + 1) / pieces),
          input.road.width * 0.5 + 0.5,
        ).bounds,
      );
    const n = Math.ceil((leg.end - leg.start) / 2);
    // Claim width and use the actual ground under both shoulders.
    const previous = new Map<number, number>();
    for (let i = 0; i <= n; i++) {
      const u = i / n,
        at = interpolate(leg.a, leg.b, u),
        s = leg.start + (leg.end - leg.start) * u;
      const opening = crossings.find((c) => s >= c.interval[0] && s <= c.interval[1]);
      for (const side of [-input.road.width * 0.5, 0, input.road.width * 0.5]) {
        const p = offset(at, leg.yaw, side, 0),
          y = roadY(input, p);
        const wet = input.wetDistance?.(p) ?? Infinity;
        const prev = previous.get(side);
        if (!Number.isFinite(y) || Number.isNaN(wet) || wet < 2.2)
          refuse(
            input,
            "terrain",
            "Ground access crosses water or invalid terrain",
            opening?.belt,
            p,
          );
        if (prev !== undefined && Math.abs(y - prev) > ((leg.end - leg.start) / n) * 0.1 + 1e-6)
          refuse(
            input,
            "terrain",
            "Road approach exceeds its admitted walking grade",
            opening?.belt,
            p,
          );
        previous.set(side, y);
        if (opening) {
          const [first, last] = opening.interval;
          const value =
            opening.a.center.y +
            ((opening.b.center.y - opening.a.center.y) * (s - first)) / (last - first);
          if (Math.abs(y - value) > 0.18)
            refuse(
              input,
              "terrain",
              "A beam or floated floor cannot repair a gate threshold against this ground",
              opening.belt,
              p,
            );
        }
      }
    }
  }
  let at = 0;
  for (const [i, p] of input.road.points.entries()) {
    at += distance(p, input.road.points[i - 1] ?? p);
    const door = crossings.find((v) => at >= v.interval[0] && at <= v.interval[1]);
    const y = door
      ? door.a.center.y +
        ((door.b.center.y - door.a.center.y) * (at - door.interval[0])) /
          (door.interval[1] - door.interval[0])
      : roadY(input, p);
    measurements.set(at, { ...p, y });
  }
  for (const site of crossings) {
    measurements.set(site.interval[0], site.a.center);
    measurements.set(site.interval[1], site.b.center);
  }
  return {
    width: input.road.width,
    source: input.road.points.map((p) => ({ ...p })),
    crossings,
    points: [...measurements].sort(([a], [b]) => a - b).map(([, p]) => p),
    protectedAccess: bounds,
  };
}
