import type { Bounds, PageInput, Surface, XZ } from "../contracts";
import { boundsOf, dice, pointInPolygon } from "../core";
import { expand, spatialIndex, touches } from "../core/spatial";
import { masonryAccess, masonryRecipe } from "../resolver/masonry";
import type { Parcel } from "./frontage";
import type { District } from "./district";
import type { RoadPiece } from "./types";
import { address, corners, distance, heading, offset, relative } from "./metric";
import { streetGrade } from "./street-lift";
import { conflict } from "./wayside";
import type { Slot } from "./pockets";

type Quad = readonly [XZ, XZ, XZ, XZ];
type Clearance = (
  d: District,
  q: Quad,
  loop: readonly XZ[],
  bounds: Bounds,
  kerb?: number,
  across?: number,
) => boolean;
type Span = {
  id: string;
  at: XZ;
  yaw: number;
  length: number;
  width: number;
  source: string;
  ground: number;
};
const gallery = {
  width: 11.4,
  depth: 8.1,
  stairLeft: true,
  stairWidth: 1.32,
  bays: 3,
  galleryRise: 3.08,
};
const courtWidth = 9,
  aisle = 2.42;

/** @param bottom - Kerb height of the lower road. @param top - Opposite kerb.
 * @param run - Dry metres *between* the trimmed carriageways. No stretched
 * flight if the two shelves are too close, flat or steep. A low ramp of
 * one or two centimetres is not a civic stair.
 * @returns Rise only when the complete staircase, including both landings,
 * can stand between the approaches. */
export function stairRise(bottom: number, top: number, run: number) {
  const rise = top - bottom;
  return run >= 6.2 && run <= 15 && rise >= 0.265 && rise <= 1.8 && rise <= run * 0.15
    ? rise
    : undefined;
}

/** @param input - Already legal, local page request. @param districts -
 * Ranked town rings. @param roads - Solved and trimmed native road sections.
 * @param surface - Same field, in absolute metres, as the route projector.
 * @param clear - Existing exclusion check, including pins and both kerbs.
 * @returns Reserved deeds. Allocate a stair and its receiving gallery as
 * one pair before domestic leases; no backtracking into a neighbour page.
 * A rejected stair is vacant soil, not a rotated or floating placeholder. */
export function hillFronts(
  input: PageInput,
  districts: readonly District[],
  roads: readonly RoadPiece[],
  surface: Surface,
  clear: Clearance,
): Parcel[] {
  if (
    !input.protectedLand ||
    !districts.length ||
    (input.map.context?.tradition !== "warm-masonry" &&
      !input.map.features.some((f) => f.context?.tradition === "warm-masonry"))
  )
    return [];
  const grade = streetGrade(input.map, surface);
  const demand = expand(input.bounds, 56);
  const authored = new Set(
    input.map.features
      .filter((f) => f.kind === "line" && f.role === "road" && !f.id.startsWith("~auto:"))
      .map((f) => f.id),
  );
  const spans: Span[] = [];
  for (const road of roads) {
    const { route } = road;
    const link = route.links[0],
      a = route.nodes[0],
      b = route.nodes[1];
    if (
      road.classId !== "road" ||
      !a ||
      !b ||
      !link ||
      link.use ||
      link.deck ||
      link.bend ||
      route.tram?.length ||
      route.links.length !== 1 ||
      link.width < 3 ||
      link.width > 9 ||
      a.y !== b.y
    )
      continue;
    const p = offset(road.at, road.yaw, a.x, a.z),
      q = offset(road.at, road.yaw, b.x, b.z);
    const length = distance(p, q);
    if (length < 6.5 || !touches(expand(boundsOf([p, q]), 28), demand)) continue;
    spans.push({
      id: road.id,
      source: road.source,
      at: { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 },
      yaw: heading(p, q),
      width: link.width,
      length,
      ground: road.at.y + a.y,
    });
  }
  const context = (p: XZ) => {
    const c = input.contextAt(p);
    return c.era === "medieval" && c.tradition === "warm-masonry" && c.density !== 0
      ? c
      : undefined;
  };
  const elevation = (road: Span, p: XZ) =>
    road.ground + (grade?.at(p) ?? 0) + (road.width >= 6.4 ? 0.04 : 0);
  // Use the slot centre for ownership and the entire closed deed for clearance.
  // Its first two reference corners lie on the surveyed near street axis.
  const parcel = (
    road: Span,
    face: XZ,
    yaw: number,
    width: number,
    depth: number,
    id: string,
    other?: Span,
  ): Parcel | undefined => {
    const at = offset(face, yaw, 0, -depth / 2);
    const points = corners(at, yaw, width, depth);
    const b = boundsOf(points);
    if (!touches(b, demand) || !context(face) || !points.every(context)) return;
    const c = context(at),
      d = districts.find((t) => pointInPolygon(at, t.zone.points));
    if (!d || !c || !points.every((p) => pointInPolygon(p, d.zone.points))) return;
    const radius = Math.hypot(width, depth) / 2;
    if (
      surface.wetDistance(at) < radius + 11 ||
      (surface.seaDistance?.(at) ?? Infinity) < radius + 32
    )
      return;
    const edge = width / 2 + 1,
      along = road.width / 2,
      back = -depth - (other ? other.width / 2 : 1);
    const q: Quad = [
      offset(face, yaw, edge, along),
      offset(face, yaw, -edge, along),
      offset(face, yaw, -edge, back),
      offset(face, yaw, edge, back),
    ];
    if (!clear(d, q, points, b, road.width, other?.width)) return;
    return {
      id,
      at,
      yaw,
      width,
      depth,
      context: c,
      source: d.zone.id,
      verge: 0,
      roadWidth: road.width,
      station: 0,
      count: 1,
      corridor: road.id,
      block: 0,
      pavingWidth: width,
      kerbReach: 0,
      returns: [],
      centerScore: Math.max(0, 1 - distance(at, d.center) / d.radius),
      urbanity: surface.urbanityAt?.(at) ?? 1,
      density: c.density ?? d.density,
      bounds: b,
      village: false,
      court: false,
      exposed: false,
      ribbon: true,
    };
  };
  // A stone tray overlaps the actual soil. Reject the placement if the back
  // would float, the hill would cut through it or the entry would need a jump.
  const seat = (p: Parcel, road: Span, loggia: boolean): Parcel | undefined => {
    const { id, at, width, depth, yaw } = p;
    const face = offset(at, yaw, 0, depth / 2),
      kerb = elevation(road, face);
    const loop = corners(at, yaw, width, depth);
    const support = surface.bearing?.(loop);
    const levels = loop.map((q) => surface.groundAt(q));
    const low = support?.min ?? Math.min(...levels),
      high = support?.max ?? Math.max(...levels);
    const front = loop.slice(2).map((q) => elevation(road, q));
    const y = Math.max(kerb + 0.048, high + 0.024);
    if (y - low > 0.249 || front.some((z) => y - z > 0.16 || y < z - 0.02)) return;
    const options = loggia
      ? [{ classId: "masonry-loggia", params: gallery }]
      : [{ classId: "masonry-house", params: { width, depth } }];
    const flag: Slot = {
      id: id + ":sill",
      at,
      width,
      depth,
      y: y - 0.25,
      options: [{ classId: "public-paving", params: { width, depth, rise: 0.25 } }],
    };
    return { ...p, hill: [flag, { id, at, width, depth, y, options }] };
  };
  const paired: Parcel[][] = [];
  const drawn = spans.filter((s) => s.width < 6.4 && s.length >= 14 && authored.has(s.source));
  // Only face opposite, parallel, *separate* streets with a shared overlap.
  // This is a street-planning decision, not a distance query on loose pins.
  const near = spatialIndex(
    drawn.map((o) => ({
      bounds: expand(
        boundsOf([offset(o.at, o.yaw, 0, -o.length / 2), offset(o.at, o.yaw, 0, o.length / 2)]),
        23,
      ),
      value: o,
    })),
  );
  if (grade)
    for (const a of drawn) {
      const ends = boundsOf([
        offset(a.at, a.yaw, 0, -a.length / 2),
        offset(a.at, a.yaw, 0, a.length / 2),
      ]);
      for (const b of near(ends)) {
        if (a.source === b.source || Math.abs(Math.sin(b.yaw - a.yaw)) > 1e-7) continue;
        const q = relative(a.at, a.yaw, b.at);
        const begin = Math.max(-a.length / 2, q.z - b.length / 2),
          end = Math.min(a.length / 2, q.z + b.length / 2);
        if (end - begin < 17.5) continue;
        const depth = Math.abs(q.x) - (a.width + b.width) * 0.5;
        if (depth < 6.2 || depth > 15) continue;
        const yaw = a.yaw - (Math.sign(q.x) * Math.PI) / 2;
        const face = offset(a.at, a.yaw, Math.sign(q.x) * a.width * 0.5, (begin + end) * 0.5);
        const back = offset(face, yaw, 0, -depth);
        const base = elevation(a, face),
          rise = stairRise(base, elevation(b, back), depth);
        if (rise === undefined) continue;
        const id = address(a.id, b.id, "rise");
        const court = parcel(a, face, yaw, courtWidth, depth, id, b);
        if (!court) continue;
        // Read the first *actual open arch* from the maker. The centre of a
        // gallery can be a pier; it is never a safe inference for the street.
        const recipe = masonryRecipe({
          id,
          context: court.context,
          classId: "masonry-loggia",
          seed: 0,
          lod: 2,
          params: gallery,
        });
        const access = recipe && masonryAccess(recipe);
        if (!access?.entrance) continue;
        const x = -access.entrance.x;
        if (Math.abs(x) + gallery.width / 2 + 0.5 > (end - begin) / 2) continue;
        const portal = offset(back, yaw, x, -b.width);
        const plaza = parcel(b, portal, yaw, gallery.width, gallery.depth, id + ":loggia");
        const hall = plaza && seat(plaza, b, true);
        if (!hall) continue;
        // Both lower wings are level, not inclined planes. Pay one low entry
        // lip, sampled over the whole lower half, rather than burying that
        // terrace halfway up the grade. Never let it exceed a normal step.
        const side = courtWidth / 2,
          edge = aisle / 2;
        const low = corners(offset(face, yaw, 0, -depth / 4), yaw, courtWidth, depth / 2);
        const support = surface.bearing?.(low);
        const y = Math.max(
          base,
          (support?.max ?? Math.max(...low.map((p) => surface.groundAt(p)))) + 0.006,
        );
        if (
          y - base > 0.118 ||
          y - (support?.min ?? Math.min(...low.map((p) => surface.groundAt(p)))) > 0.213
        )
          continue;
        const high = corners(offset(face, yaw, 0, -depth * 0.75), yaw, courtWidth, depth / 2);
        const crown = surface.bearing?.(high);
        if (
          crown
            ? crown.max > y + rise - 0.01 || crown.min < y - 0.213
            : high.some(
                (p) => surface.groundAt(p) > y + rise - 0.01 || surface.groundAt(p) < y - 0.213,
              )
        )
          continue;
        const exceeds = [-side, -edge, 0, edge, side].some((i) => {
          const p = offset(face, yaw, i, 0),
            r = offset(back, yaw, i, 0);
          return (
            Math.abs(elevation(a, p) - base) > 0.038 ||
            Math.abs(elevation(b, r) - base - rise) > 0.038
          );
        });
        if (exceeds) continue;
        const deck: Slot = {
          id,
          at: court.at,
          width: courtWidth,
          depth,
          y,
          options: [
            {
              classId: "masonry-court",
              params: { width: courtWidth, depth, rise, routeWidth: aisle },
            },
          ],
        };
        paired.push([
          { ...court, hill: [deck], hillGroup: id },
          { ...hall, hillGroup: id },
        ]);
      }
    }
  const pairs = paired
    .filter(
      ([p, h]) =>
        p &&
        h &&
        !paired.some(
          ([other, hall]) =>
            other &&
            hall &&
            other.id < p.id &&
            (conflict(p, other) || conflict(p, hall) || conflict(h, other) || conflict(h, hall)),
        ),
    )
    .flat();
  const lots: Parcel[] = [];
  for (const road of spans) {
    const cells = Math.max(1, Math.round((road.length - 1.2) / 8));
    const pitch = (road.length - 1.2) / cells;
    if (pitch < 5.7) continue;
    // Keep the whole-course pitch and address even on a very long hand
    // stroke; visit only slots projected onto this bounded observer window.
    const center = { x: (demand.max.x + demand.min.x) / 2, z: (demand.max.z + demand.min.z) / 2 };
    const extent = distance(demand.min, demand.max) / 2 + road.width * 0.5;
    const station = relative(road.at, road.yaw, center).z;
    const first = Math.max(0, Math.ceil((station - extent) / pitch + (cells - 1) / 2));
    const last = Math.min(cells - 1, Math.floor((station + extent) / pitch + (cells - 1) / 2));
    for (let i = first; i <= last; i++)
      for (const sign of [-1, 1]) {
        const yaw = road.yaw + (sign * Math.PI) / 2,
          along = (i - (cells - 1) / 2) * pitch;
        const face = offset(road.at, road.yaw, (-sign * road.width) / 2, along);
        if (!touches(demand, boundsOf([face])) || !context(face)) continue;
        const id = address(road.id, "arcade", sign, i);
        const density = context(face)?.density ?? 0.4;
        if (dice(input.map.seed, id + ":occupied") > Math.min(0.976, density * 1.9)) continue;
        const w = Math.min(10.98, pitch - 0.255);
        for (const depth of [10.2, 8.4, 7.1]) {
          const deed = parcel(road, face, yaw, w, depth, id);
          if (!deed || pairs.some((o) => conflict(o, deed))) continue;
          const p = seat(deed, road, false);
          if (!p) continue;
          lots.push(p);
          break;
        }
      }
  }
  const competing = spatialIndex(lots.map((p) => ({ bounds: expand(p.bounds, 0.21), value: p })));
  return pairs.concat(
    lots.filter((p) => !competing(p.bounds).some((o) => o.id < p.id && conflict(p, o))),
  );
}
