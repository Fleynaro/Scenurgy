import type { Point, RoutePort } from "../../core/index";
import type { RouteFinish, RouteSkin } from "../../core/skin";
import type { RoadSettings } from "../section";
import type { PlannedNode } from "./plan";

/** The same road-edge and walking envelope already reserved by the ordinary hub. */
export interface RoundaboutSector {
  readonly tag: string;
  readonly a: { readonly inner: Point; readonly width: number };
  readonly b: { readonly inner: Point; readonly width: number };
  readonly opening: boolean;
}
interface Approach {
  readonly core: RoutePort;
  readonly edge: string;
  readonly section: RoadSettings | undefined;
}
interface Splitter {
  readonly edge: string;
  readonly polygon: readonly Point[];
  readonly dashes: readonly (readonly Point[])[];
}
interface Layout {
  readonly apronRadius: number;
  readonly splitters: readonly Splitter[];
}

export const roundaboutPalette: Readonly<Record<string, RouteFinish>> = {
  roundapron: { color: 0x918a7e, substance: "stone", roughness: 0.96 },
  roundisland: { color: 0x687249, substance: "plant", roughness: 1 },
  roundkerb: { color: 0xa39e91, substance: "concrete", roughness: 0.97 },
};

const tolerance = 1e-6;
const compactSplitHalf = 0.40;
const apronWidth = 0.65;
const mountHeight = 0.055;
const islandHeight = 0.235;
const area = (a: Point, b: Point, c: Point) =>
  (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
const lerp = (a: Point, b: Point, t: number): Point =>
  [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const lift = (p: Point, h: number): Point => [p[0], p[1] + h, p[2]];
const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[2] - b[2]);
/** A chord's closest point may be well inside BOTH vertices' radii. */
function clearance(c: Point, a: Point, b: Point) {
  const x = b[0] - a[0], z = b[2] - a[2];
  const t = ((c[0] - a[0]) * x + (c[2] - a[2]) * z) / (x * x + z * z);
  return distance(c, lerp(a, b, Math.min(1, Math.max(0, t))));
}

/** Lane width is physical clearance between inlet nose and outside kerb,
 * not the width of a selected texture. Both site and skin use it. */
export const roundaboutLane = (sections: readonly (RoadSettings | undefined)[]) =>
  Math.max(4.35, ...sections.map(q => (q?.laneWidth ?? 0) + 1.15));

/** Fits a physical single-lane ring, not every junction with three/four lines.
 * The hard ring width is measured to every chord of the original fan. A pair
 * of full traffic lanes still has to fit each way around its splitter.
 * The circulation does not displace sidewalks, driveways or neighboring lots. */
export function fitRoundabout(
  node: PlannedNode, sectors: readonly RoundaboutSector[],
  arms: readonly Approach[], p: RoadSettings, requested?: number,
): Layout | undefined {
  if (node.footY !== undefined || arms.length < 3 || arms.length > 4 || p.curb < 0.07 ||
      !Number.isFinite(node.radius)) return undefined;
  const c = node.at;
  const surveyed = arms.map((a) => ({ a, p: a.section, d: distance(c, a.core.center) }));
  if (surveyed.some(({ a, p: q, d }) => {
    if (!q || q.lanes !== 2 || q.opposing !== 0.5 || q.laneWidth < (node.roundaboutAnnular ? 2.72 : 2.85)) return true;
    const frame = a.core;
    const x = frame.center[0] - c[0], z = frame.center[2] - c[2];
    return d < 5 || Math.abs(frame.center[1] - c[1]) > 1e-5 ||
      (x * frame.forward[0] + z * frame.forward[2]) / d < 0.998 ||
      Math.abs(x * frame.right[0] + z * frame.right[2]) > 0.13 ||
      frame.width / 2 - (node.roundaboutAnnular ? .25 : compactSplitHalf) < 2.72 - tolerance;
  })) return undefined;

  const lane = roundaboutLane(surveyed.map(({ p }) => p));
  const edgeRoom = Math.min(...sectors.map(({ a, b }) => clearance(c, a.inner, b.inner))) - lane;
  // Give the circulating lane its full width in front of the splitter nose,
  // then leave enough arm to deflect the two lanes without pinching either.
  const splitterRoom = Math.min(...surveyed.map(({ d }) => d)) - lane - 1.18;
  const apronRadius = requested ?? Math.min(5.5, Math.floor(Math.min(edgeRoom, splitterRoom) * 10) / 10);
  if (!Number.isFinite(apronRadius) || apronRadius < 1.80 ||
      apronRadius > Math.min(edgeRoom, splitterRoom) + tolerance) return undefined;
  const splitters = surveyed.map(({ a, d, p: q }): Splitter => {
    // Use only the native shoulder in a narrow arm, then let the flared
    // entry begin at the roundabout. Never narrow its old 2.75 m lane.
    const splitHalf = node.roundaboutAnnular ? Math.max(.25,
      Math.min(compactSplitHalf, a.core.width / 2 - (q?.laneWidth ?? 2.72))) : compactSplitHalf;
    const { center, right, forward, width } = a.core;
    const at = (x: number, along: number, h = 0): Point =>
      [center[0] + x * right[0] + (along - d) * forward[0], c[1] + h,
       center[2] + x * right[2] + (along - d) * forward[2]];
    const start = apronRadius + lane;
    const end = d - 0.11;
    const polygon = [
      at(0.01, start), at(-splitHalf, start + 0.46), at(-splitHalf, end - 0.13),
      at(-0.19, end), at(0.19, end), at(splitHalf, end - 0.13), at(splitHalf, start + 0.46),
    ];
    // Right-hand traffic: from the driver's inward frame this is on their right.
    // Broken white give-way line only across the inbound lane. Paint is non-solid.
    const from = -width / 2 + 0.23;
    const piece = (-splitHalf - 0.20 - from) / 3;
    const dashes = Array.from({ length: 3 }, (_, i) => {
      const x = from + i * piece, y = start + 0.35;
      return [at(x, y, 0.009), at(x, y + 0.19, 0.009),
        at(x + piece * 0.63, y + 0.19, 0.009), at(x + piece * 0.63, y, 0.009)];
    });
    return { edge: a.edge, polygon, dashes };
  });
  return { apronRadius, splitters };
}

function radial(c: Point, v: Point, r: number, h = 0): Point {
  const f = r / distance(c, v);
  return [c[0] + (v[0] - c[0]) * f, c[1] + h, c[2] + (v[2] - c[2]) * f];
}
function triangle(
  skin: RouteSkin, id: string, finish: string, a: Point, b: Point, c: Point, solid = true,
) {
  // Polygon clipping makes tapered tips and shared collinear edges harmless.
  // Test packed coordinates: a near-collinear triangle must not enter contacts.
  const packed = (v: Point): Point => [Math.fround(v[0]), v[1], Math.fround(v[2])];
  const sign = area(packed(a), packed(b), packed(c));
  if (sign > tolerance) skin.tri(id, finish, a, b, c, solid);
  else if (sign < -tolerance) skin.tri(id, finish, a, c, b, solid);
}
function face(skin: RouteSkin, id: string, finish: string, p: readonly Point[], solid = true) {
  const a = p[0];
  if (!a) return;
  for (let i = 1; i + 1 < p.length; i++) triangle(skin, id, finish, a, p[i]!, p[i+1]!, solid);
}
/** Split a convex surface by the next splitter edge. Keep its outgoing piece
 * once; the remaining convex interior is clipped by the following edge. */
function cut(p: readonly Point[], a: Point, b: Point) {
  const inside: Point[] = [], outside: Point[] = [];
  for (let i = 0; i < p.length; i++) {
    const v = p[i]!, w = p[(i+1) % p.length]!;
    const side = area(a, b, v), next = area(a, b, w);
    (side >= 0 ? inside : outside).push(v);
    if ((side < 0) !== (next < 0)) {
      const joint = lerp(v, w, side / (side - next));
      inside.push(joint);
      outside.push(joint);
    }
  }
  return { inside, outside };
}
function driveway(
  skin: RouteSkin, id: string, quad: readonly Point[], splitter?: Splitter,
) {
  const emit = (p: readonly Point[]) => {
    // The driving host takes an ordered two-face strip as a legal spawn
    // heading. These annular cells aren't straight strips: use a different
    // diagonal/order so it never picks a radial direction into the centre.
    const tip = p.at(-1);
    if (!tip) return;
    for (let i = 0; i + 2 < p.length; i++)
      triangle(skin, id, "road", p[i]!, p[i+1]!, tip);
  };
  if (!splitter) return emit(quad);
  let candidate = quad;
  for (let i = 0; i < splitter.polygon.length && candidate.length; i++) {
    const { inside, outside } = cut(candidate, splitter.polygon[i]!,
      splitter.polygon[(i + 1) % splitter.polygon.length]!);
    emit(outside);
    candidate = inside;
  }
}

/** Cut the real road/collision surface away under the centre and each splitter.
 * Subdivisions follow the same surveyed outer chords and shared endpoints at
 * all detail levels. A painted circle or a raised mesh over asphalt is not a
 * valid substitute: it leaves collision and surface picking ambiguous. */
export function addRoundabout(
  skin: RouteSkin, id: string, c: Point, layout: Layout,
  sectors: readonly RoundaboutSector[], p: RoadSettings,
) {
  const byEdge = new Map(layout.splitters.map((s) => [s.edge, s]));
  for (const { a, b, tag, opening } of sectors) {
    const v = a.inner, w = b.inner;
    const angle = Math.atan2(area(c, v, w), (v[0] - c[0]) * (w[0] - c[0]) +
      (v[2] - c[2]) * (w[2] - c[2]));
    const cells = Math.max(2, Math.ceil(angle / (Math.PI / 24)));
    const sample = (j: number) => j === 0 ? v : j === cells ? w : lerp(v, w, j / cells);
    const inner = layout.apronRadius - apronWidth;
    const splitter = opening ? byEdge.get(tag) : undefined;
    for (let j = 0; j < cells; j++) {
      const u = sample(j), v = sample(j + 1);
      const Ra = radial(c, u, layout.apronRadius), Rb = radial(c, v, layout.apronRadius);
      driveway(skin, id + ".circulation", [Ra, u, v, Rb], splitter);
      const Aa = radial(c, u, inner, mountHeight), Ab = radial(c, v, inner, mountHeight);
      face(skin, id + ".mountable", "roundapron", [Aa, Ra, Rb, Ab]);
      const Ia = lift(Aa, islandHeight - mountHeight), Ib = lift(Ab, islandHeight - mountHeight);
      skin.quad(id + ".central-kerb", "roundkerb", Aa, Ab, Ib, Ia, true);
      triangle(skin, id + ".central-island", "roundisland", lift(c, islandHeight + 0.10), Ia, Ib);
    }
    if (splitter) {
      const { polygon, dashes } = splitter;
      const top = polygon.map((x) => lift(x, Math.min(p.curb, 0.105)));
      face(skin, id + ".splitter." + tag, "roundapron", top);
      for (let i = 0; i < polygon.length; i++) {
        const j = (i + 1) % polygon.length;
        skin.quad(id + ".splitter-kerb." + tag, "roundkerb", polygon[i]!, polygon[j]!, top[j]!, top[i]!, true);
      }
      if (p.stripe > 0) for (const dash of dashes) face(skin, id + ".yield." + tag, "paint", dash, false);
    }
  }
}
