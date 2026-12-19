import { stadiumEnvelope } from "@scenurgy/buildings-pack/stadium/layout";
import { decodeStadium } from "@scenurgy/buildings-pack/stadium/parameters";
import type { Area, Bounds, Line, XZ } from "../contracts";
import { boundsOf, dice, pointInPolygon } from "../core/geometry";
import type { Obligation, Prepared } from "../core/prepare";
import { compareId, expand, featureBounds, featureWidth, spatialIndex } from "../core/spatial";
import { corners, heading, occupies, offset, sweep, within } from "./metric";
import { precinctBoundary, russianVenue } from "./venue-access";

const surveyLimit = 18;
const maxCities = 20;
const entryDepth = 5;

const middle = (r: Bounds): XZ => ({
  x: (r.min.x + r.max.x) / 2, z: (r.min.z + r.max.z) / 2,
});
const modernVenue = (c: ReturnType<Prepared["contextAt"]>) =>
  (c.era === undefined || c.era === "modern") &&
  (c.density ?? 0.78) >= 0.57 && (c.urbanDetail ?? 1) > 0.4 && (c.industry ?? 0) < 0.4;

/** @param world - Prepared requirements, with no display-page bias.
 * @returns Optional stadium sites, not generated meshes. Use only a real
 * adjoining road on a positively marked large city. The required-placement
 * transaction still checks full native bounds, terrain, waterways, protected
 * uses, collision and the approach against all other reservations.
 * An impossible or absent venue remains optional and does not become a city error. */
export function stadiumObligations(world: Prepared): Obligation[] {
  const { map, contextAt, protectedLand, landUseOverlap } = world;
  if (map.mode !== "exterior") return [];
  const towns = map.features.filter((f): f is Area => f.kind === "area" && f.role === "city")
    .sort(compareId);
  if (!towns.length) return [];
  const roads = spatialIndex(map.features.flatMap((f) =>
    f.kind === "line" && f.role === "road" && !(f.height ?? 0) && featureWidth(f) >= 10
      ? [{ bounds: featureBounds(f), value: f }] : []));
  const excluded = spatialIndex(map.features.flatMap((f) =>
    f.kind === "area" && (f.role === "lake" ||
      f.role === "sea" || f.role === "forest" || f.role === "field")
      ? [{ bounds: featureBounds(f), value: f }] : []));
  const strokes = spatialIndex(map.features.flatMap((f) =>
    f.kind === "line" && (f.role === "road" || f.role === "tram" || f.role === "river")
      ? [{ bounds: featureBounds(f), value: f }] : []));
  const authoredVenues = map.features.filter(f =>
    f.kind === "point" && f.role === "object" && f.need?.classId === "stadium");
  const leases: Obligation[] = [];
  for (const town of towns.slice(0, maxCities)) {
    const bounds = boundsOf(town.points);
    const span = Math.min(bounds.max.x - bounds.min.x, bounds.max.z - bounds.min.z);
    const size = (bounds.max.x - bounds.min.x) * (bounds.max.z - bounds.min.z);
    // A small settlement cannot pay an entire multi-block site. Draw just
    // once per signed city rather than once per page or per lot.
    if (span < 360 || size < 210000 ||
        dice(map.seed, town.id + ":stadium-opportunity") >= 0.34) continue;
    const centre = middle(bounds);
    const r = contextAt(centre);
    if (!modernVenue(r) || authoredVenues.some(f =>
      f.kind === "point" && pointInPolygon(f.at, town.points))) continue;
    const id = JSON.stringify(["stadium", town.id]);
    const seed = Math.floor(65536 * dice(map.seed, id + ":appearance"));
    const params = decodeStadium({
      fieldLength: 54, fieldWidth: 40, runoff: 3, trackWidth: 0,
      standDepth: 8, standRise: 5, tiers: 2, roofCover: 0.38, rounding: 0.23, seed,
      accentColour: r.region === "russia" ? 0x735044 : 0x3e5d72,
    });
    const site = stadiumEnvelope(params);
    const candidates = roads(bounds).slice().sort(compareId).flatMap((road: Line) =>
      road.points.flatMap((a, i) => {
        const b = road.points[i + 1];
        if (!b || Math.hypot(a.x - b.x, a.z - b.z) < site.width + 18) return [];
        return [0.32, 0.68].flatMap((t) => {
          const kerb = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
          // A venue serves a district edge without occupying the most
          // intensely residential, expensive centre just because a line runs through it.
          if (Math.hypot(centre.x - kerb.x, centre.z - kerb.z) < span * 0.2) return [];
          return [1, -1].map((side) => ({
            kerb, road, segment: i, yaw: heading(a, b) + side * Math.PI / 2,
            rank: dice(map.seed, JSON.stringify([id, road.id, i, t, side])),
          }));
        });
      })).sort((a, b) => a.rank - b.rank || compareId(a.road, b.road));
    const queue = candidates.slice(0, surveyLimit);
    // A public waiting space belongs to the city-scale collector, not each
    // sports shell. Keep the compact site as a single fallback subject to the
    // original lottery and fit; placement commits at most one copy of this id.
    const civic = span >= 530 && size >= 300000 && russianVenue(r) &&
      (r.density ?? 0.78) >= 0.67 && (r.urbanDetail ?? 1) >= 0.72;
    const metropolitan = span >= 775 && (r.density ?? 0.78) >= 0.78;
    function propose(precinct: boolean): Obligation | undefined {
      for (const row of queue) {
        const streetWidth = featureWidth(row.road);
        if (precinct && streetWidth < 16) continue;
        const depth = precinct ? metropolitan ? 16 : 12 : entryDepth;
        const at = offset(row.kerb, row.yaw, 0, -streetWidth / 2 - depth - site.depth / 2);
        const apron = offset(at, row.yaw, 0, site.depth / 2 + depth / 2);
        const lot = corners(at, row.yaw, site.width + 2, site.depth + 2);
        if (![at, apron, ...lot].every(p => pointInPolygon(p, town.points) && modernVenue(contextAt(p)))) continue;
        if (protectedLand?.(lot) || excluded(expand(boundsOf(lot), 2)).length ||
            landUseOverlap?.(lot, ["industrial", "service"])) continue;
        const approach = {
          at: apron, width: 4, depth, yaw: row.yaw,
          ...(russianVenue(contextAt(apron)) && { stadiumStreet: { id: row.road.id, width: streetWidth } }),
          ...(precinct && { precinct: { mouth: metropolitan ? 16 : 12 } }),
        };
        // An automatic venue cannot borrow working land to get to its
        // gate. Survey the flared mouth and the compact retry independently
        // in the same two shapes that the native placement will reserve.
        const footprint = precinct ? precinctBoundary(approach) :
          corners(apron, row.yaw, approach.width, approach.depth);
        if (landUseOverlap?.(footprint, ["industrial", "service"])) continue;
        if (precinct) {
          // Walkers cannot cross an admitted rail/water/other road to reach
          // this plaza. The selected straight segment may touch its mouth;
          // its neighbouring bends, including in the same stroke, may not.
          if (!approach.stadiumStreet || footprint.some((p, i) =>
            !russianVenue(contextAt(p)) || !modernVenue(contextAt(p)) ||
            !within(town.points, p, footprint[(i + 1) % footprint.length] ?? p, 0.01)) ||
            protectedLand?.(footprint) || excluded(boundsOf(footprint)).length ||
            strokes(boundsOf(footprint)).some(f => f.points.some((a, i) => {
              const b = f.points[i + 1];
              return !!b && !(f.id === row.road.id && i === row.segment) &&
                occupies(footprint, sweep(a, b, featureWidth(f) / 2 + 0.05));
            }))) continue;
        }
        return {
          id, source: town.id, priority: town.priority ?? 0, optional: true,
          streetPriority: "before-local-layout",
          need: { classId: "stadium", providerId: "buildings.stadium", params, yaw: row.yaw },
          points: [at], area: town, approach,
        };
      }
      return undefined;
    }
    const enlarged = civic ? propose(true) : undefined;
    if (enlarged) leases.push(enlarged);
    const compact = propose(false);
    if (compact) leases.push(compact);
  }
  return leases;
}
