import {
  decodeThermal,
  thermalPins,
  thermalPlan,
} from "@scenurgy/buildings-pack/thermal/parameters";
import {
  decodeRefinery,
  refineryPins,
  refineryPlan,
} from "@scenurgy/buildings-pack/refinery/parameters";
import type { Area, Line, Values, XZ } from "../contracts";
import {
  boundsOf,
  dice,
  pointInPolygon,
  segmentDistance,
} from "../core/geometry";
import type { Obligation, Prepared } from "../core/prepare";
import {
  compareId,
  expand,
  featureBounds,
  featureWidth,
  spatialIndex,
} from "../core/spatial";
import { chooseIndustry } from "./industry";
import { corners, heading, offset } from "./metric";

const lotLimit = 18;
const surveyLimit = 6;
const housingClearance = {thermal:26, refinery:80} as const;

function area(a: Area) {
  let value = 0;
  for (const [i, p] of a.points.entries()) {
    const q = a.points[(i + 1) % a.points.length];
    if (q) value += p.x * q.z - p.z * q.x;
  }
  return Math.abs(value) * 0.5;
}
function separation(p: XZ, a: Area) {
  if (pointInPolygon(p, a.points)) return 0;
  return a.points.reduce((d, q, i) => {
    const prev = a.points[(i - 1 + a.points.length) % a.points.length];
    return prev ? Math.min(d, segmentDistance(p, prev, q)) : d;
  }, Infinity);
}

function access(road: Line, p: XZ) {
  return road.points.flatMap((a, i) => {
    const b = road.points[i + 1];
    if (!b) return [];
    const x = b.x - a.x,
      z = b.z - a.z,
      length = Math.hypot(x, z);
    if (length < 45) return [];
    const t = ((p.x - a.x) * x + (p.z - a.z) * z) / (length * length);
    if (t < 0.19 || t > 0.81) return [];
    const foot = { x: a.x + x * t, z: a.z + z * t };
    const reach = Math.hypot(p.x - foot.x, p.z - foot.z);
    if (reach < 22 || reach > 210) return [];
    const normal = heading(p, foot);
    return [{ road, foot, normal, reach }];
  });
}

/** @param prepared - One normalized, signed vector drawing and its context queries.
 * @returns Bounded optional plants on painted industry or an explicit work
 * district. The required pass still surveys each building, terrain, and road
 * receiver against caves, wet land, old fabric and pins. Omission is normal. */
export function industrialObligations(prepared: Prepared): Obligation[] {
  const { map, contextAt } = prepared;
  if (map.mode !== "exterior") return [];
  const zones = map.features.filter(
    (f): f is Area =>
      f.kind === "area" &&
      (f.role === "context" ||
        (f.role === "district" && f.context?.landUse === "industrial")) &&
      (f.context?.industry ?? 0) >= 0.45,
  );
  if (!zones.length) return [];
  // An extended terminus can disappear when a different editor map or
  // page halo opens. Only the original submitted street can sign this gate.
  const roads = spatialIndex(prepared.authoredRoads.flatMap((road) =>
    featureWidth(road) >= 8 ? [{value:road,bounds:featureBounds(road)}] : []));
  const dwellings = map.features.filter(
    (f): f is Area =>
      f.kind === "area" &&
      (f.role === "city" || f.role === "settlement") &&
      !f.id.startsWith("~auto:") &&
      f.context?.landUse !== "industrial" &&
      f.context?.landUse !== "service",
  );
  const result: Obligation[] = [];
  zones.sort(compareId);
  for (const zone of zones.slice(0, lotLimit)) {
    const bounds = boundsOf(zone.points);
    const centre = {
      x: (bounds.min.x + bounds.max.x) / 2,
      z: (bounds.min.z + bounds.max.z) / 2,
    };
    const neighbours = dwellings.filter((a) => separation(centre, a) < 380);
    const settlementArea = Math.max(0, ...neighbours.map(area));
    if (!neighbours.length) continue;
    const joins = roads(expand(bounds, 110))
      .flatMap((r) => access(r, centre))
      .sort((a, b) => a.reach - b.reach || compareId(a.road, b.road));
    for (const join of joins.slice(0, surveyLimit)) {
      const c = contextAt(centre);
      // A city outline is a population proxy, not a row of houses. Any
      // waived centre distance on a drawn work district is replaced below
      // by exclusive coverage of the actual buffered footprint.
      const programme = chooseIndustry(
        {
          id: zone.id,
          width: Math.max(
            bounds.max.x - bounds.min.x,
            bounds.max.z - bounds.min.z,
          ),
          depth: Math.min(
            bounds.max.x - bounds.min.x,
            bounds.max.z - bounds.min.z,
          ),
          dry: true, // complete signed profile is deferred to required placement
          terrainRelief: 0,
          access: featureWidth(join.road) >= 11 ? "collector" : "local-service",
          use: "industrial",
          industry: c.industry ?? 0,
          settlementArea,
          distanceFromHomes: zone.role === "district" ? housingClearance.refinery : Math.min(
            ...neighbours.map((a) => separation(centre, a)),
          ),
        },
        map.seed,
        c,
      );
      if (!programme) continue;
      const refinery = programme === "refinery";
      const id = JSON.stringify(["industry", zone.id, programme]);
      const seed =
        1 +
        Math.floor(
          dice(map.seed, JSON.stringify(["required", id])) * 2147483646,
        );
      const style = c.region === "russia" ? "russia" : "american";
      const cost = c.cost ?? 0.5;
      const h = decodeThermal({...thermalPins(seed, style, cost), gateOpen:true});
      const r = refineryPins(seed, style, cost);
      const fit: { width: number; depth: number; params: Values }[] = refinery
        ? [1, 0.84, 0.68].map((scale) => {
            const params = decodeRefinery({
              ...r,
              width: Math.max(104, Math.round(r.width * scale * 2) / 2),
              depth: Math.max(104, Math.round(r.depth * scale * 2) / 2),
            });
            const { width, depth } = refineryPlan(params);
            return { width, depth, params };
          })
        : [
            h,
            decodeThermal({
              ...h,
              hallSpan: Math.min(h.hallSpan, 42),
              wings: 1,
              towers: Math.min(h.towers, 2),
              stacks: Math.min(h.stacks, 3),
              doubleRow: false,
            }),
            decodeThermal({
              ...h,
              hallSpan: 32,
              wings: 1,
              towers: 1,
              stacks: 2,
              doubleRow: false,
            }),
          ].map((params) => {
            const { width, depth } = thermalPlan(params);
            // A generated plant has no viewer representation. The thermal
            // decoder also fills the Gallery-only roof cutaway, and the world
            // resolver rejects that field even when its value is zero.
            const { cutaway: _galleryOnly, ...physical } = params;
            return { width, depth, params: physical };
          });
      const clearHomes = housingClearance[programme];
      let chosen: Obligation | undefined;
      for (const { width, depth, params } of fit) {
        // Local +Z is the actual access gate. Keep its kerb setback short,
        // and do not substitute a disconnected neighbouring pad.
        const at = offset(
          join.foot,
          join.normal,
          0,
          -depth / 2 - featureWidth(join.road) / 2 - 4.5,
        );
        const footprint = corners(at, join.normal, width + 12, depth + 12);
        if (!footprint.every((p) => pointInPolygon(p, zone.points))) continue;
        if (prepared.landUseOverlap?.(footprint, ["residential", "mixed", "service"]))
          continue;
        if (footprint.some((p) => (contextAt(p).industry ?? 0) < 0.45))
          continue;
        if (footprint.some((p) => neighbours.some((a) => separation(p, a) < clearHomes))) {
          // A drawn work district may sit inside a city outline. Its entire
          // spacing band must be positively owned by industrial land, not
          // just four points on a park, home or adjoining mixed plot.
          const buffer = corners(at, join.normal, width + 12 + 2 * clearHomes,
            depth + 12 + 2 * clearHomes);
          if (zone.role !== "district" || !prepared.landUseCovers?.(buffer, ["industrial"])) continue;
        }
        const gate = refinery
          ? refineryPlan(decodeRefinery(params)).gate.width
          : thermalPlan(decodeThermal(params)).gate.width;
        const approach = {
          at: offset(at, join.normal, 0, depth / 2 + 2.25),
          width: gate,
          depth: 4.5,
          yaw: join.normal,
          industrialStreet: { id: join.road.id, width: featureWidth(join.road) },
        };
        chosen = {
          id,
          source: zone.id,
          priority: zone.priority ?? 0,
          need: {
            classId: programme,
            providerId: "buildings." + programme,
            yaw: join.normal,
            params,
          },
          points: [at],
          area: zone,
          optional: true,
          streetPriority: "before-local-layout",
          approach,
        };
        break;
      }
      if (!chosen) continue;
      result.push(chosen);
      break;
    }
  }
  return result;
}
