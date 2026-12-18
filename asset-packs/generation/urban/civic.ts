import { boundsOf, dice, pointInPolygon, segmentDistance } from "../core";
import { touches } from "../core/spatial";
import { corners, distance, interpolate, occupies, offset, relative, sweep } from "./metric";
import type { Feature, LandUseQuery, PageInput } from "../contracts";
import type { Parcel } from "./frontage";
import { groundUse, openUse } from "./garden";
import { collectorWidth } from "./interchange";
import type { Kind } from "./pockets";
import type { FuelSurvey } from "./fuel-access";
import { servicedBy } from "./court-access";
import { allocate } from "./projection";
import { attributedSite, localProgramme } from "./regional";

/**
 * @param lot - An at-grade frontage with its full uncut street address.
 * @param seed - The map seed, never an observer or job number.
 * @param features - At-grade transport access; elevated tracks do not turn a lane into a destination.
 * @param workingLand - Effective polygon coverage after authored overlays.
 * @returns A local shop, a public hall on a collector, or no override.
 *
 * Reserve one spur of a two-block walk, one bank of the street and one
 * frontage station. Missing sites stay vacant in the programme rather than
 * moving a landmark to another owner when a later page comes online. The
 * planning layer only pins use, not a gallery example or a native provider.
 */
export function civicFrontage(
  lot: Parcel,
  seed: number,
  features: readonly Feature[] = [],
  workingLand?: LandUseQuery,
): Kind | undefined {
  if (
    lot.village ||
    lot.court ||
    lot.exposed ||
    !lot.kerbReach ||
    lot.context.era === "medieval" ||
    lot.width < 25 ||
    lot.depth < 24 ||
    lot.urbanity < 0.8 ||
    lot.density <= 0.5 ||
    lot.centerScore < 0.22
  )
    return;
  // A short independent business can occupy a terminal lot of an
  // existing trade corridor. Retain height diversity by leaving most
  // shop leases under the ordinary office or apartment stock.
  const use = groundUse(lot, "commercial", seed);
  if (
    lot.station === 0 &&
    (use === "retail" || use === "hospitality") &&
    dice(seed, lot.id + ":single-tenant") < 0.38
  ) {
    const hall = use === "retail" && lot.width >= 29 && dice(seed, lot.id + ":market") < 0.42;
    // Keep the end-of-row rent test and all pre-existing parks. Only a
    // full depth trading plot can pay a three-metre paved loop on FOUR
    // sides in addition to its internal cross passage. Do not promote a
    // small store because a deck happens to pass above it.
    const detail = lot.context.urbanDetail ?? 1;
    if (
      use === "retail" &&
      lot.width >= 29 &&
      lot.depth >= 25 &&
      lot.pavingWidth >= lot.width &&
      detail > 0 &&
      !lot.bench
    ) {
      const link = features.some(
        (f) =>
          f.kind === "line" &&
          f.role === "tram" &&
          !(f.height ?? 0) &&
          f.points.some((pt, i) => {
            const a = f.points[i - 1];
            return !!a && segmentDistance(lot.at, a, pt) < 94;
          }),
      );
      const collector = lot.roadWidth >= collectorWidth;
      const catchment = link && (hall || (collector && lot.centerScore > 0.54));
      const regional = hall && collector && lot.centerScore > 0.65;
      if ((catchment || regional) && dice(seed, lot.id + ":open-trade") < detail) {
        // A compact central valley on shallower plots, a glazed chimney
        // over the crossing when the side galleries run deep enough.
        const long = lot.depth > lot.width + 2;
        return {
          classId: "commercial",
          params: {
            purpose: "market",
            groundUse: "retail",
            floors: 1,
            marketRoof: long ? "monitor" : "butterfly",
            marketGoods: long ? "fresh" : collector ? "craft" : "mixed",
            width: Math.floor((lot.width - 6) * 10) / 10,
            depth: Math.floor((lot.depth - 6) * 10) / 10,
          },
        };
      }
    }
    return {
      classId: "commercial",
      params: {
        purpose: hall ? "market" : "shop",
        groundUse: use,
        floors: 1 + Math.floor(2 * dice(seed, lot.id + ":attic")),
      },
    };
  }
  if (lot.roadWidth < collectorWidth) return;
  const pair = Math.floor(lot.block / 2);
  const pick = (key: string) => dice(seed, lot.corridor + ":civic:" + String(pair) + ":" + key);
  // The signed outward normal distinguishes opposite banks of the same
  // shared road. Oblique streets need no cardinal-direction classification.
  const bank = Math.sin(lot.yaw) + Math.cos(lot.yaw) > 0;
  const chosenBank = pick("bank") < 0.5;
  if (
    lot.block !== pair * 2 + Math.floor(pick("block") * 2) ||
    bank !== chosenBank ||
    lot.station !== Math.floor(lot.count * pick("station"))
  )
    return;
  const programme = pick("programme");
  // A dedicated civic circus can only take a wide, deep, walkable collector
  // frontage already elected for a rare public programme. Keep the foyer
  // and rings well inside the measured property; native fit is final.
  const permanentCircus =
    (lot.context.era === undefined || lot.context.era === "modern") &&
    (lot.context.urbanDetail ?? 1) > 0.25 &&
    !lot.bench && lot.width >= 29 && lot.depth >= 29 &&
    lot.pavingWidth >= lot.width && lot.centerScore > 0.48 && lot.density >= 0.65;
  if (permanentCircus && pick("circus") < 0.075) {
    return { classId: "circus", providerId: "buildings.circus" };
  }
  // A walk-up neighbourhood and a metropolitan centre need different
  // institutions. Reuse an ALREADY elected collector address; no extra
  // footprint or new claim on a park, residence, or manually placed hall.
  // An authored residential designation wins over inferred market grain.
  const homeWard = lot.context.landUse === "residential" ||
    (lot.townGrain !== "market" && lot.centerScore < (lot.townGrain === "estate" ? .66 : .48));
  const nonWorking = lot.context.landUse !== "service" && lot.context.landUse !== "industrial";
  if (lot.context.region === "russia" && (!lot.context.era || lot.context.era === "modern") &&
      homeWard && nonWorking && lot.density >= .60 && (lot.context.urbanDetail ?? 1) > 0 &&
      (lot.context.industry ?? 0) < .45 && programme < .86 &&
      !workingLand?.(corners(lot.at,lot.yaw,lot.width,lot.depth), ["service","industrial"])) {
    return wardStock(lot, programme < .46, pick);
  }
  const purpose =
    programme < 0.35
      ? "museum"
      : programme < 0.62
        ? "library"
        : programme < 0.82
          ? "exhibition"
          : "theatre";
  return {
    classId: "commercial",
    params: {
      purpose,
      groundUse: "lobby",
      floors: 2 + Math.floor(pick("galleries") * (purpose === "library" ? 4 : 2)),
    },
  };
}

/** Reuse the same existing clinic and house-of-culture stock on either
 * type of vetted public frontage. Wealth sets finishes at the resolver,
 * not whether a ward can receive an institution. */
function wardStock(lot: Parcel, clinic: boolean, pick: (key: string) => number): Kind {
  // Clinics need daylight and repeated consultation rooms. A district
  // house of culture has fewer, taller storeys and a broad assembly roof.
  // Keep a tail of the ordinary exhibition/library/theatre stock.
  return { classId: "commercial", params: {
    purpose: clinic ? "clinic" : "community", groundUse: "lobby", signScript: "cyrillic",
    floors: clinic ? 2 + Math.floor(2 * pick("care-storeys")) : 2,
    storeyHeight: clinic ? 3.35 + .35 * pick("ward-height") : 4.2 + .55 * pick("hall-height"),
    roof: clinic ? "flat" : lot.width > lot.depth ? "vault" : "pediment",
    footprint: clinic ? "rectangle" : "chamfer", taper: 0, setbacks: 0, antenna: 0,
    glazing: clinic ? .42 : .22, curtainWall: clinic ? .08 : .15,
    windowStyle: clinic ? "punched" : "ribbon", roofGlazing: 0,
    signage: .88, crownSpan: clinic ? .65 : .89, plant: clinic ? .25 : 0,
  } };
}

const wardSeparation=111;
const automaticWardOffers=new WeakSet<Kind>();
/** A proposal has not earned replacement rights until its entire outdoor
 * programme, including the arrival, has been fitted from native stock. */
export const inferredWardOffer=(offer:Kind)=>automaticWardOffers.has(offer);
type WardEntrance=Readonly<{families:number; mouth:Parcel["at"]}>;
/** Find a real lobby lease and its served bank. A private drive, park or
 * inaccessible road remains ineligible, regardless of neighbourhood demand. */
function wardEntrance(lot:Parcel,input:PageInput,survey:FuelSurvey,procedural:boolean):WardEntrance|undefined{
  const { at, yaw, depth, width, roadWidth, context: c } = lot;
  if (c.region !== "russia" ||
      (c.era !== undefined && c.era !== "modern") ||
      c.landUse === "service" || c.landUse === "industrial" ||
      c.centrality === 0 || (c.industry ?? 0) >= .4 || (c.urbanDetail ?? 1) < .55 ||
      lot.density < .59 || lot.urbanity < .8 || lot.court || lot.village || lot.exposed ||
      lot.linkHouse || lot.ribbon || lot.bench || lot.recreation || lot.returns.length ||
      width < 24 || depth < 24 || roadWidth < 8.8 || roadWidth > 12.5 || !lot.kerbReach ||
      !survey.lots || (!procedural&&!input.map.features.some(f => f.kind === "area" && f.role === "city" && f.id === lot.source))) return;
  const setback = lot.verge + lot.kerbReach;
  const mouth = offset(at, yaw, 0, depth / 2 + setback);
  const road = servicedBy(survey.plan.pieces, survey.plan.heritage,
    offset(mouth, yaw, 0, roadWidth / 2), yaw, roadWidth, 12.5);
  const l = road?.route.links[0];
  if (!road || !l) return;
  const [a, b] = [road.route.nodes[l.from], road.route.nodes[l.to]];
  const loc = relative(road.at, road.yaw, mouth);
  const read = input.streetContextAt ?? input.contextAt;
  const street = allocate(l, read(road.at));
  if (!a || !b || street.lanes !== 2 || (loc.x < 0 ? street.walkLeft ?? 0 : street.walkRight ?? 0) < 1.4 ||
      Math.abs(Math.abs(loc.x) - roadWidth / 2) > .0001 ||
      Math.min(loc.z - a.z, b.z - loc.z) < 4.5) return;
  const border = corners(offset(at, yaw, 0, setback / 2), yaw, Math.max(width, lot.pavingWidth), depth + setback);
  const local = (ctx: Parcel["context"]) => ctx.region === "russia" &&
    (ctx.era === undefined || ctx.era === "modern") && ctx.density !== 0 &&
    ctx.centrality !== 0 && (ctx.industry ?? 0) < .4 && (ctx.urbanDetail ?? 1) >= .55;
  const bed = survey.surface.bearing?.(border);
  if (!bed || Math.max(Math.abs(bed.min - 5), Math.abs(bed.max - 5)) > .001 ||
      input.protectedLand?.(border) || input.landUseOverlap?.(border, ["service", "industrial"]) ||
      [at, ...border, mouth].some(p => !local(input.contextAt(p)) ||
        (survey.surface.urbanReliefAt?.(p) ?? 0) > 0 || survey.surface.waterAt(p) !== undefined)) return;
  // A narrow painted exclusion can cut a public wing without touching
  // either its pivot or the four rectangle corners. Test the true edge.
  const boundary = boundsOf(border);
  for (const f of input.map.features) {
    if (f.kind !== "area" || !f.context || local({ ...c, ...f.context }) ||
        !touches(boundary, boundsOf(f.points))) continue;
    if (border.some(p => pointInPolygon(p, f.points)) ||
        (procedural&&f.points.some(p=>pointInPolygon(p,border)))) return;
    let a = f.points.at(-1);
    for (const b of f.points) {
      if (a && occupies(border, sweep(a, b, 0))) return;
      a = b;
    }
  }
  const families = new Set<string>();
  for (const raw of survey.lots) {
    if (raw.id === lot.id || raw.source !== lot.source || distance(raw.at, at) > (procedural?110:92) ||
        raw.green || raw.parkWalk || raw.estateGarden || raw.promenade || raw.bank ||
        raw.quayAccess || raw.recreation || !raw.kerbReach) continue;
    const site = attributedSite(raw, input), sc = site.context;
    if (sc.region !== "russia" || site.density <= .53 ||
        sc.landUse === "service" || sc.landUse === "industrial" || openUse(site, input.map.seed) ||
        [.25,.5,.75].some(t => survey.surface.waterAt(interpolate(at, site.at, t)) !== undefined)) continue;
    const existing = civicFrontage(site, input.map.seed, input.map.features, input.landUseOverlap);
    if (existing && ["clinic","community"].includes(String(existing.params?.purpose))) return;
    if (!existing && distance(raw.at,at)<=92 && localProgramme(site,input.map.seed)?.classId==="apartment")
      families.add(site.id);
  }
  if (families.size < 3) return;
  return {families:families.size,mouth};
}

// A page may see an additional clipped outer row. Never rank candidates
// by that observer's exact apartment count. On genuinely overlapping
// street catchments compare immutable physical frontages, then a seeded
// address draw for ties. No city is required to get either institution.
const wardSurveyCache=new WeakMap<FuelSurvey,Map<string,WardEntrance|null>>();
function inferredWardEntrance(lot:Parcel,input:PageInput,survey:FuelSurvey):WardEntrance|undefined{
  let entries=wardSurveyCache.get(survey);
  if(!entries){entries=new Map();wardSurveyCache.set(survey,entries);}
  const old=entries.get(lot.id);if(old!==undefined)return old??undefined;
  const chosen=localProgramme(lot,input.map.seed);
  const fit=chosen?.providerId==="russia.civic-commercial"&&!chosen.params&&
    groundUse(lot,"commercial",input.map.seed)==="lobby"&&!openUse(lot,input.map.seed)&&
    !civicFrontage(lot,input.map.seed,input.map.features,input.landUseOverlap)&&
    dice(input.map.seed,lot.id+":inferred-neighbourhood-service")<.89
    ? wardEntrance(lot,input,survey,true):undefined;
  entries.set(lot.id,fit??null);
  return fit;
}

/** @param lot - Existing unpinned regional lobby, not a fresh lot.
 * @param input - Immutable drawing, owner survey and active user priorities.
 * @param survey - Physical sidewalks and nearby housing leases. */
export function neighbourhoodInstitution(lot: Parcel, input: PageInput, survey: FuelSurvey): Kind | undefined {
  const pick = (key: string) => dice(input.map.seed, lot.id + ":neighbourhood-civic:" + key);
  if(!lot.source.startsWith("~auto:")){
    const fit=wardEntrance(lot,input,survey,false);
    if(!fit||pick("opportunity")>=.78)return;
    return wardStock(lot,pick("programme")<(fit.families>=5?.63:.49),pick);
  }
  const fit=inferredWardEntrance(lot,input,survey);
  if(!fit||!survey.lots)return;
  // Prefer a broader local sidewalk bank with enough real residual
  // public frontage for people waiting/arriving, not another isolated
  // office car park. Same scalar comparisons on both page sides.
  const score=(l:Parcel)=>Math.min(38,l.width)+.43*l.roadWidth+
    6*l.centerScore+2.3*(1-Math.abs(2*(l.station+.5)/l.count-1)) +
    1.1*dice(input.map.seed,l.id+":inferred-institution-location");
  const ours=score(lot);
  for(const raw of survey.lots){
    if(raw.id===lot.id||raw.source!==lot.source||distance(raw.at,lot.at)>wardSeparation+22)continue;
    const site=attributedSite(raw,input), other=score(site);
    if(other<ours||other===ours&&site.id>lot.id)continue;
    const alternate=inferredWardEntrance(site,input,survey);
    if(!alternate||distance(fit.mouth,alternate.mouth)>wardSeparation)continue;
    // Do not withhold service across a river because a nominally
    // nearer frontage is on the opposite bank.
    if([.25,.5,.75].some(t=>survey.surface.waterAt(interpolate(fit.mouth,alternate.mouth,t))!==undefined))continue;
    return;
  }
  const clinic=pick("inferred programme")<
(lot.townGrain==="estate"?.24:.59)+(Math.min(8,fit.families)-3)*.044;
  const offer=wardStock(lot,clinic,pick);
  automaticWardOffers.add(offer);
  return offer;
}

/** @param candidate - Locally assigned or pinned programme.
 * @returns True for infrequent public halls. The stock cache can afford a
 * wider supplier pool for these without multiplying ordinary tower variants. */
export function isLandmark(candidate: Kind): boolean {
  return candidate.classId === "circus" || (
    candidate.classId === "commercial" &&
    ["museum", "exhibition", "library", "theatre", "clinic", "community"].includes(String(candidate.params?.purpose))
  );
}
