import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { RoutePort } from "@scenurgy/routes-pack/core";
import type { Lod } from "../contracts";
import { tramFrame } from "./transit";
import type { RouteSpec, TramCourse } from "./types";

type P = Readonly<{ x: number; s: number; y: number }>;
type Face = readonly [P, P, P];
type Rect = Readonly<{ l: number; r: number; a: number; b: number }>;
type Side = -1 | 1;
export type CurbStop = Readonly<{
  course: number;
  side: Side;
  at: number;
  tactileX: number;
  poleX: number;
  tactileY: number;
  poleY: number;
}>;
const tactileWidth = .22, tactileDepth = 6;
const postDepth = .44, postWidth = .07;
const epsilon = .0001;

export const curbStopStock = { tactileWidth, tactileDepth, postDepth, postWidth } as const;
/** Shared exactly with the installed flat contact-network mast sockets. */
export const tramGantryStock = { interval: 28, flatInset: 1.67, shoe: .27 } as const;

/** @param track - One flat, straight signed rail course.
 * @returns The orthogonal course frame used by the visible items and native
 * faces. An authored course may be reversed against the road graph. */
function trackFrame(track: TramCourse) {
  const { x, z, rx, rz } = tramFrame(track, 0);
  return (u: number, y: number, v: number): P => ({
    x: (u - x) * rx + (v - z) * rz,
    s: (v - z) * rx - (u - x) * rz,
    y,
  });
}

function facesFrom(meshes: readonly GalleryMesh[], project: ReturnType<typeof trackFrame>) {
  const walk: Face[] = [], motor: Face[] = [];
  for (const m of meshes) {
    // In the Russian cut, two flush rims and their asphalt centre are
    // separate native materials. Count just the upward named sidewalk
    // tops, not all the fascia, end caps or optical kerb batches.
    const lips = m.material === "routes:kerb"
      ? m.surfaces?.filter(r => /\.(?:street|garden)-lip$/.test(r.part)) ?? [] : [];
    const target = m.material === "routes:walk" || lips.length ? walk
      : m.material === "routes:road" || m.material === "routes:verge" ? motor : undefined;
    if (!target) continue;
    const { indices, positions } = m;
    const ranges = lips.length ? lips : [{ firstIndex: 0, indexCount: indices.length }];
    const point = (i: number) => {
      const k = 3 * Number(indices[i]);
      return project(Number(positions[k]), Number(positions[k + 1]), Number(positions[k + 2]));
    };
    for (const range of ranges) for (let i = range.firstIndex; i < range.firstIndex + range.indexCount; i += 3) {
      const a = point(i), b = point(i + 1), c = point(i + 2);
      // Same upward face convention as in Drive. The kerb vertical faces,
      // decorative paint, and the tram stock are not bearing stock.
      if ((b.s - a.s) * (c.x - a.x) - (b.x - a.x) * (c.s - a.s) > 1e-9)
        target.push([a, b, c]);
    }
  }
  return { walk, motor };
}

function clip(polygon: readonly P[], axis: "x" | "s", edge: number, high: boolean): P[] {
  const out: P[] = [];
  let a = polygon.at(-1);
  if (!a) return out;
  let inside = high ? a[axis] <= edge : a[axis] >= edge;
  for (const b of polygon) {
    const next = high ? b[axis] <= edge : b[axis] >= edge;
    if (inside !== next) {
      const t = (edge - a[axis]) / (b[axis] - a[axis]);
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, s: a.s + (b.s - a.s) * t });
    }
    if (next) out.push(b);
    a = b;
    inside = next;
  }
  return out;
}

/** Clip actual, non-overlapping native surfaced triangles to the full
 * rectangle. A sample in the centre would miss a crossing drop or a seam.
 * Read the installed deck, never an inferred sidewalk from nominal width. */
function overlap(faces: readonly Face[], r: Rect) {
  let area = 0, low = Infinity, high = -Infinity;
  for (const f of faces) {
    if (f.every(p => p.x < r.l) || f.every(p => p.x > r.r) ||
        f.every(p => p.s < r.a) || f.every(p => p.s > r.b)) continue;
    const q = clip(clip(clip(clip(f, "x", r.l, false), "x", r.r, true), "s", r.a, false), "s", r.b, true);
    if (q.length < 3) continue;
    let face = 0;
    for (const [i, p] of q.entries()) {
      const n = q[(i + 1) % q.length]!;
      face += p.x * n.s - n.x * p.s;
    }
    if (Math.abs(face) < 1e-9) continue;
    area += Math.abs(face) / 2;
    for (const p of q) {
      low = Math.min(low, p.y);
      high = Math.max(high, p.y);
    }
  }
  return { area, low, high };
}

const rect = (x0: number, x1: number, a: number, b: number): Rect =>
  ({ l: Math.min(x0, x1), r: Math.max(x0, x1), a, b });
const footprint = (x: number, s: number, w: number, d: number) =>
  rect(x - w / 2, x + w / 2, s - d / 2, s + d / 2);

const intersects = (a: Rect, b: Rect): boolean =>
  a.l < b.r && b.l < a.r && a.a < b.b && b.a < a.b;

function supports(walk: readonly Face[], motor: readonly Face[], r: Rect) {
  const expected = (r.r - r.l) * (r.b - r.a);
  if (overlap(motor, r).area > epsilon) return;
  const hit = overlap(walk, r);
  if (Math.abs(hit.area - expected) > Math.max(.00025, expected * .000015)) return;
  return hit;
}

/** Choose paired curb locations only where the actual two-lane road has a
 * supported, connected sidewalk on that same side. It is already the only
 * lane in its direction, shared with the tram; do not nominate a boarding
 * point across a second motor lane or invent a protected central island.
 * This describes pedestrian access to a curb stop, not boarding simulation. */
function fitCourse(
  track: TramCourse,
  course: number,
  meshes: readonly GalleryMesh[],
  ports: readonly RoutePort[],
  recover: boolean,
): CurbStop[] {
  const length = Math.hypot(track.a.x - track.b.x, track.a.z - track.b.z);
  if (track.reserved || track.hub || track.bend || track.height || track.garage ||
      length < 30 || (!recover && Math.floor((track.start + track.end) / 216) % 3 !== 0)) return [];
  const project = trackFrame(track);
  const physical = ports.map(p => ({ port: p, at: project(...p.center) }));
  const roads = physical.filter(x => x.port.surface === "road");
  if (roads.length !== 2 || roads.some(r => r.port.profile?.lanes !== 2) ||
      !roads.some(r => Math.abs(r.at.s) < .025) ||
      !roads.some(r => Math.abs(r.at.s - length) < .025)) return [];
  const { walk, motor } = facesFrom(meshes, project);
  if (!walk.length || !motor.length) return [];
  const out: CurbStop[] = [];
  for (const side of [-1, 1] as const) {
    const paired = physical.filter(({ port, at }) => port.surface === "walk" && side * at.x > 0);
    const first = paired.find(r => Math.abs(r.at.s) < .025);
    const last = paired.find(r => Math.abs(r.at.s - length) < .025);
    if (!first || !last) continue;
    const inner = Math.max(...[first,last].map(({ at,port }) => side * at.x - port.width / 2));
    const outer = Math.min(...[first,last].map(({ at,port }) => side * at.x + port.width / 2));
    const kerb = Math.max(...roads.map(r => side * r.at.x + r.port.width / 2));
    if (inner < kerb - .002 || inner > kerb + .12 || outer - inner < 1.6) continue;
    const tactile = side * (inner + .24), pole = side * (outer - .16);
    const mast = track.width / 2 - tramGantryStock.flatInset;
    const bays = Math.ceil(length / tramGantryStock.interval);
    const feet = Array.from({ length: bays }, (_, j) => footprint(
      side * mast, (j + .5) / bays * length,
      tramGantryStock.shoe + .12, tramGantryStock.shoe + .12,
    ));
    // A genuinely open 1.2 m line between both portals, not only a flat
    // mesh underneath a gantry. Fit on either side of the stock sockets.
    const walking = 1.22;
    const maxLeft = Math.abs(pole) - postWidth / 2 - .045 - walking;
    const edge = tramGantryStock.shoe / 2 + .072;
    const choices = [inner + .085, mast - edge - walking,
      mast + edge, maxLeft];
    if (!choices.some(left => {
      if (left < inner + .084 || left > maxLeft + 1e-7) return false;
      const path = rect(side * left, side * (left + walking), .12, length - .12);
      return !feet.some(f => intersects(path, f)) && supports(walk, motor, path);
    })) continue;
    // Shift the stop along the same curb when a mast occupies the default
    // bay. Never paint tactile marks around or through a support pedestal.
    for (const spacing of [.19, .12, .08, .04, 0]) {
      const at = .5 + side * spacing, s = at * length;
      const marker = footprint(tactile, s, tactileWidth, tactileDepth);
      const signPost = footprint(pole, s + side * 2.35, postWidth, postDepth);
      if (feet.some(f => intersects(marker, f) || intersects(signPost, f))) continue;
      const mark = supports(walk, motor, marker);
      const sign = supports(walk, motor, signPost);
      if (!mark || !sign || mark.high - mark.low > .012 || sign.high - sign.low > .012) continue;
      out.push({ course, side, at, tactileX: tactile, poleX: pole, tactileY: mark.high, poleY: sign.high });
      break;
    }
  }
  return out;
}

/** A stopped tram is not a new civil road. Only one flat shared street
 * span can be fitted; a bridge, turnback head or fan keeps its old stock. */
export function fitCurbStops(
  route: RouteSpec,
  meshes: readonly GalleryMesh[],
  ports: readonly RoutePort[],
  lod: Lod,
  detail: number,
  recover = false,
) {
  const l = route.links[0];
  if (lod === 2 || detail < .2 || !l || route.links.length !== 1 || route.turnHeads?.length ||
      l.bend || l.deck || l.use || l.transitOnly || l.from === l.to ||
      route.nodes[l.from]?.y !== 0 || route.nodes[l.to]?.y !== 0) return [];
  const sites = route.tram?.flatMap((track, course) =>
    fitCourse(track, course, meshes, ports, recover)) ?? [];
  // A nominated recovery is an atomic pair. Final owner cuts or a higher
  // detail must not leave only one direction boarding this particular site.
  return recover && (sites.length !== 2 || sites[0]?.side !== -1 || sites[1]?.side !== 1)
    ? [] : sites;
}
