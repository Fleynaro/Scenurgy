import type { PageInput, Surface } from "../contracts";
import { dice } from "../core";
import { panelDoors } from "../resolver/regional";
import type { Parcel } from "./frontage";
import { corners, offset, distance, relative } from "./metric";
import { directTraffic } from "./traffic";
import type { RoadPiece } from "./types";
import { landingRest } from "./landing-rest";
import { terraceTree } from "./terrace-tree";
import { panelTiles, shoulder } from "./panel";
import { clearWalk, type Slot } from "./pockets";
import { attributedSite, localProgramme } from "./regional";
import { level, surveyBench } from "./terrace";

/** @param lot - Oriented building lease. @param street - Single survey-approved straight.
 * @param pieces - Physical arms retained after intersection trimming.
 * @param heritage - Excluded historical assemblies.
 * @returns Separate left/right distances on the actual building-side footway.
 * A straight can terminate well inside a parcel's frontage. The remainder is
 * NOT automatically land: at a skew fork its junction can consume the corner. */
function kerbLimits(lot: Parcel, street: RoadPiece, pieces: readonly RoadPiece[],
  heritage: ReadonlySet<string>) {
  const { at, yaw, route } = street;
  const link = route.links[0];
  if (!link) return;
  const a = route.nodes[link.from], b = route.nodes[link.to];
  if (!a || !b) return;
  const mouth = offset(lot.at, lot.yaw, 0, lot.depth / 2 + lot.verge + lot.kerbReach);
  const q = relative(at, yaw, mouth);
  if (Math.abs(Math.abs(q.x) - link.width / 2) > 0.0001) return;
  const half = lot.pavingWidth / 2;
  function limit(z: number) {
    const end = offset(at, yaw, 0, z);
    const x = relative(mouth, lot.yaw, end).x;
    if (Math.abs(x) >= half) return Math.sign(x) * half;
    // Only a physical, collinear extension can contribute more walk.
    // Routes retains at least two metres after the hub trim. Use at most
    // the outer metre, leaving the inner return and all traffic posts alone.
    for (const j of pieces) {
      if (j.classId !== "junction" || heritage.has(j.id) || j.route.tram?.length ||
          Math.abs(j.at.y - at.y) > 0.0001) continue;
      for (const arm of j.route.links) {
        if (arm.width !== lot.roadWidth || arm.from !== 0 || arm.use || arm.deck ||
            arm.bend || arm.crossing || arm.transitOnly) continue;
        const node = j.route.nodes[arm.to];
        if (!node || node.y || distance(end, offset(j.at, j.yaw, node.x, node.z)) > 0.0001) continue;
        const toward = relative(end, lot.yaw, j.at);
        if (Math.abs(toward.z) < 0.0001 && toward.x * x > 0 && !directTraffic(j, {}))
          return Math.sign(x) * Math.min(half, Math.abs(x) + 1);
      }
    }
    return x;
  }
  const u = limit(a.z), v = limit(b.z);
  return { walkLeft: -Math.min(u, v), walkRight: Math.max(u, v) };
}


/** @param lot - One graded plot already admitted for a detached residence.
 * @param input - Same authored masks and zoning used at the native pivot.
 * @param surface - Retained terrain triangles. @param rise - Public walkway level.
 * @param street - Measured road span. @param pieces - Its possible junction returns.
 * @param heritage - Reserved period roads.
 * @returns A level apartment foundation, two or one physical door approaches
 * and a sloping court joining the street, or the original unchanged fallback.
 * This is not a vehicular kerb cut. A surveyed sidewalk is required upstream. */
export function panelTerrace(lot: Parcel, input: PageInput, surface: Surface, rise: number,
  street: RoadPiece, pieces: readonly RoadPiece[], heritage: ReadonlySet<string>): Parcel | undefined {
  const { id, at, yaw, width, depth, pavingWidth: span } = lot;
  if (!lot.bench || lot.court || lot.green || lot.village || lot.exposed ||
      !lot.kerbReach || width < 15 || depth < 22 || lot.urbanity < 0.75) return;
  // Ask the same regional campaign that would have won on level terrain.
  // Never use that answer until a *different* bearing survey has passed.
  const { bench: original, ...candidate } = attributedSite(lot, input);
  if (!original || candidate.density <= 0.53) return;
  const seed = input.map.seed;
  const offer = localProgramme(candidate, seed);
  const lift = offer?.providerId === "russia.brezhnevka";
  if (!offer || (!lift && offer.providerId !== "russia.khrushchyovka")) return;
  const apron = lot.verge + lot.kerbReach;
  const center = offset(at, yaw, 0, apron / 2);
  const footprint = corners(center, yaw, span, depth + apron);
  if (input.protectedLand?.(footprint)) return;
  let plantedEdge = true;
  for (const p of [center, at, ...footprint]) {
    const c = input.contextAt(p);
    if (c.plantCover === 0 || c.parkPaths !== undefined) plantedEdge = false;
    if (c.region !== "russia" || (c.era !== undefined && c.era !== "modern") ||
        c.urbanDetail === 0 || (c.density ?? candidate.density) <= 0.53 || (c.industry ?? 0) >= 0.45)
      return;
  }
  // Compact modules leave room for gable, porch and projecting balconies.
  // Fix all dimensions that affect a stair; roof, windows, repairs, colour
  // and condition remain the neighbourhood supplier's independent choices.
  const sections = width >= 22 ? 2 : 1;
  const bays = sections === 1 && width >= 18 ? 2 : 1;
  const bayWidth = lift ? 3.2 : 3.25, coreWidth = lift ? 3.05 : 2.85;
  const run = lift ? 10 : 9.4, block = sections * (2 * bays * bayWidth + coreWidth);
  const high = dice(seed, id + ":slope-storeys") > 0.38;
  const building = { ...offer, params: {
    sections, bays, bayWidth, coreWidth, depth: run, floors: (lift ? 8 : 4) + Number(high),
    ...(lift ? { annexDepth: 0, stagger: 0, coreStep: -0.28, plinth: 0.44, porchDepth: 1.24 }
      : { plinth: 0.4, canopyDepth: 1.24 }),
  }};
  const stairs = panelDoors({ ...building, id, seed, lod: 1, context: candidate.context,
    maxWidth: width, maxDepth: depth, frontage: "private" });
  if (!stairs?.[0] || stairs.length !== sections) return;
  const landing = stairs[0].approach[1], axes = Math.abs(stairs[0].approach[0]);
  if (stairs.some(({ approach: [x, z] }) =>
    Math.abs(Math.abs(x) - axes) > 0.0001 || Math.abs(z - landing) > 0.0001)) return;
  const garden = depth / 2 - landing;
  const ends = kerbLimits(lot, street, pieces, heritage);
  if (!ends) return;
  const trim = { ...ends, span: Math.min(span, block + 1.36), rear: Math.max(0, (depth - run) / 2 - 2.35) };
  const tiles = panelTiles(span, depth + apron, apron, garden, axes, trim);
  if (!tiles) return;
  const bench = surveyBench(surface, at, yaw, span, depth, apron, run, rise,
    { landing, lane: depth / 2 - shoulder });
  if (!bench) return;
  // One straight sidewalk join must track the intermediate street samples,
  // not merely meet both ends. Reject bends that would form a hidden lip.
  for (let i = 1; i < Math.ceil(span); i++) {
    const x = span * (i / Math.ceil(span) - 0.5);
    const edge = surface.groundAt(offset(at, yaw, x, bench.street)) + rise;
    if (Math.abs(edge - level(bench, x, bench.street)) > 0.036) return;
  }
  // This pedestrian frontage has no vehicular kerb cut. Preserve the
  // common signed lip even on the wider avenue; return only surplus
  // asphalt-like shoulders to grass. Keep the tree on its original bed.
  const frontWalk = clearWalk + (lot.roadWidth > 10 ? 0.45 : 0);
  const rest = plantedEdge && landingRest(lot, input, bench, axes, ends, frontWalk);
  const verge = plantedEdge ? { frontWalk, ...(rest && { restSide: rest.side }) } : {};
  const terraceCourt: Slot[] = [
    { id, at, width, depth, options: [building], y: bench.deck },
    { id: id + ":terrace", at: center, width: span, depth: depth + apron,
      options: [{ classId: "public-paving", params: {
        layout: "slab-court", width: span, depth: depth + apron, rise, apron, garden, axes, ...trim, ...verge,
      }}] },
  ];
  const tree = terraceTree(lot, input, bench, tiles, apron);
  if (tree) terraceCourt.push(tree);
  if (rest) terraceCourt.push(...rest.slots);
  return { ...lot, bench, terraceCourt };
}
