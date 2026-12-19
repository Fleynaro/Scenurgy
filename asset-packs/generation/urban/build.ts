import { parishCourt } from "./parish/court";
import { regionalAsphalt } from "./street-finish";
import type { CourtGate } from "./court-access";
import { publicWay } from "./sidewalk";
import { depotAsset } from "./depot";
import { priorityCrossings } from "./priority-crossings";
import { refugeSites } from "./refuge-sites";
import type { RoadPiece, RouteSpec } from "./types";
import type { Instance, Issue, PageInput, Parts, Surface } from "../contracts";
import { boundsOf, inBounds, owner } from "../core";
import { expand, touches } from "../core/spatial";
import { hits, offset } from "./metric";
import type { SurveyInput } from "./district";
import { streetGrade } from "./street-lift";
import { streets } from "./network";
import { recoveryStops } from "./tram-stop-recovery";
import { infill } from "./infill";
import { fittedGarageThreshold, unopposedGarageThresholds, type GarageThreshold } from "./garage-threshold";
import { directTraffic, realizeTraffic } from "./traffic";
import { planUtilities, realizeUtilities } from "./utilities";
import { LandSurface } from "../terrain/fields";
import type { Obligation } from "../core/prepare";
import { industrialDriveway } from "./venue-access";
import { snowDrifts, type SnowRoad } from "../terrain/snowdrift";

/**
 * @param input - Immutable worker request, owning rectangle and registry.
 * @param surface - Global signed shore and graded ground.
 * @param industrial - Gate mouths already certified against the native road and compound at all LODs.
 * @returns Owner-only indexed geometry plus the non-recursive ghost demand.
 * A requested page can intersect both of a route's far ends without ever
 * owning its centre; it reads the same demand, not a second private copy.
 */
export async function buildUrban(
  input: PageInput & SurveyInput,
  surface: Surface,
  industrial: readonly NonNullable<Obligation["approach"]>[] = [],
): Promise<Parts> {
  input.signal?.throwIfAborted();
  const plan = streets(input, surface);
  const grade = streetGrade(input.map, surface);
  const { pieces, paved, issues } = plan;
  const instances: Instance[] = [];
  const winterRoads: SnowRoad[] | undefined =
    input.lod !== 2 && surface instanceof LandSurface && surface.landscape.hasSeasonalSnow ? [] : undefined;
  const { pavement: reservations, layout } = publicWay(plan, input, surface);
  // Lease crossings first. A rendered road on a neighbour's page cannot
  // guess at a garage mouth from the local visible building instances.
  const drives = new Map<string, CourtGate["cut"][]>();
  // The cut belongs to the exact authored street owner. It does not depend
  // on the separate page that owns the industrial site's building mesh.
  for (const mouth of industrial) for (const piece of pieces) {
    if (piece.source !== mouth.industrialStreet?.id) continue;
    const cut = industrialDriveway(mouth, piece);
    if (cut) {
      const current = drives.get(piece.id) ?? [];
      current.push(cut);
      drives.set(piece.id,current);
    }
  }
  const district = await infill(layout, surface, plan, drives);
  // Certify optional waiting points only after ordinary access and yards.
  // Its extra survey must not influence the local layout or driveway leases.
  const rescue = grade ? undefined : recoveryStops(input, surface, plan);
  const contextFor = (piece: RoadPiece) => {
    const ambient=(input.streetContextAt??input.contextAt)(piece.at);
    return plan.heritage.has(piece.id) ? { ...ambient, era:"medieval" } : ambient;
  };
  /** Build the exact original owner recipe, or its checked local replacement. */
  const resolveRoad = (piece: RoadPiece, route: RouteSpec, planarWitness = false) => {
    const { id,classId,at,yaw }=piece;
    const context=contextFor(piece), postfit=planarWitness ? undefined : grade;
    const verifyLevelBed=postfit && context.wetness && context.roadWear &&
      regionalAsphalt(context) && postfit.localBed(piece);
    return input.resolve({
      id,classId,seed:input.map.seed,route,
      ...(context.roadWear || context.wetness || (postfit && regionalAsphalt(context))
        ? { routeTransform:{ x:at.x,z:at.z,yaw,
          ...(postfit && { verticalPostfit:true as const }),
          ...(verifyLevelBed && { verifyLevelBed:true as const }),
        } } : {}),
      context,lod:input.lod,...(input.signal && {signal:input.signal}),
    });
  };
  const tables=new Map<string,Awaited<ReturnType<typeof resolveRoad>>>();
  const movedZebras=new Map<string,number>();
  // Replace a complete crossing, never only its paint. Resolve/check the
  // real raised roadway first. If a provider declines there is no edit at
  // either actor and the normal lowered zebra stays at the old hub.
  if(!grade) for(const site of priorityCrossings(input,pieces,surface,drives,plan.heritage)) {
    const candidate=await resolveRoad(site.road,{ ...site.road.route,priorityTable:site.end });
    if(candidate.issue || !candidate.asset.meshes.some(m=>m.surfaces?.some(s=>
      s.part.endsWith(".priority-table.plateau") && s.indexCount>0)) ||
      !candidate.asset.meshes.some(m=>m.surfaces?.some(s=>s.part.includes(".priority-table.crossing.stripe.") && s.indexCount>0))) continue;
    tables.set(site.road.id,candidate);
    movedZebras.set(site.hub.id,site.arm);
  }
  // A refuge replaces a painted crossing only after both road actors are
  // admitted and the native approach proves its physical split landing.
  // Keep genuine garage claims and curb-stop access ahead of this offer.
  // Layouts with relief elsewhere still have eligible level crossings.
  // The stock island refuses vertical fitting, so request its ordinary
  // planar recipe speculatively and publish neither actor without proof.
  {
    const taken=new Set([...tables.keys(),...(rescue?.keys()??[]),...district.shedCuts.map(s=>s.piece.id)]);
    for(const site of refugeSites(input,pieces,surface,drives,taken,plan.heritage)){
      if(grade && (grade.at(site.road.at)!==0 || grade.at(site.hub.at)!==0))continue;
      const road=await resolveRoad(site.road,{...site.road.route,refuge:site.end},true);
      if(road.issue)continue;
      const surfaces=road.asset.meshes.flatMap(m=>m.surfaces??[]);
      if(![".refuge.landing",".refuge.cap",".refuge.zebra."].every(part=>
        surfaces.some(s=>s.part.includes(part)&&s.indexCount>0)))continue;
      const old=directTraffic(site.hub,input.contextAt(site.hub.at));
      if(!old)continue;
      const revised={...old.route,links:old.route.links.map((e,i)=>{
        if(i!==site.arm)return e;
        const {crossing:_old,...kept}=e;return kept;
      })};
      const hub=await resolveRoad(site.hub,revised,true);
      if(hub.issue || grade && !grade.unchangedLevel([
        { piece:site.road, meshes:road.asset.meshes },
        { piece:site.hub, meshes:hub.asset.meshes },
      ]))continue;
      tables.set(site.road.id,road);
      tables.set(site.hub.id,hub);
      movedZebras.set(site.hub.id,site.arm);
    }
  }
  // These are optional additions to existing private access, not new
  // roads. A recognised public crossing/stop, or an earlier signed drive,
  // retains its own stock. Never publish a road that refused this retrofit.
  const privateBanks = new Map<string, GarageThreshold[]>();
  for (const site of district.shedCuts) {
    const key = site.piece.id;
    if (tables.has(key) || rescue?.has(key)) continue;
    const list = privateBanks.get(key) ?? [];
    list.push(site);
    privateBanks.set(key, list);
  }
  for (const [key, sites] of privateBanks) {
    const piece = sites[0]!.piece, current = drives.get(key) ?? [];
    const admitted = unopposedGarageThresholds(current, sites);
    if (!admitted.length) continue;
    const combined = [...current, ...admitted.map(site => site.gate.cut)];
    const candidate = await resolveRoad(piece, { ...piece.route, drives: combined });
    if (candidate.issue || !admitted.every(site => fittedGarageThreshold(site, candidate.asset))) continue;
    drives.set(key, combined);
    tables.set(key, candidate);
  }
  const dependencies = new Map<string, ReturnType<typeof owner>>();
  const visible = new Set<string>();
  for (const { id, run } of paved) {
    if (hits(input.bounds, run)) visible.add(id);
  }
  for (const piece of pieces) {
    const { at, yaw, id, classId, source } = piece;
    const directed =
      classId === "junction" && !plan.heritage.has(id)
        ? directTraffic(piece, input.contextAt(at), grade)
        : undefined;
    const cuts = drives.get(id);
    const original=directed?.route ?? (cuts ? { ...piece.route, drives:cuts } :
      rescue?.has(id) ? { ...piece.route, curbRecovery:true as const } : piece.route);
    const replaced=movedZebras.get(id);
    const route=replaced===undefined ? original : {...original,links:original.links.map((span,i)=>{
      if(i!==replaced) return span;
      const {crossing: _oldDroppedCrossing,...retained}=span;
      return retained;
    })};
    if (directed)
      await realizeTraffic(
        input,
        piece,
        directed,
        instances,
        issues,
        dependencies,
      );
    if (!inBounds(input.bounds, at)) {
      if (visible.has(id)) {
        const page = owner(at);
        dependencies.set(JSON.stringify(page), page);
      }
      continue;
    }
    // Straight, level spans have a constant cross-section. Broaden it
    // for edge paint and parapets. Multi-arm, curved and elevated decks
    // keep native verification because socket trim can reach past a node.
    const link = route.links[0];
    if (
      input.crop &&
      classId === "road" &&
      route.links.length === 1 &&
      link &&
      !link.bend &&
      !link.deck &&
      !route.turnHeads?.length
    ) {
      const a = route.nodes[link.from],
        b = route.nodes[link.to];
      if (
        a &&
        b &&
        !touches(
          input.crop,
          expand(
            { min: at, max: at },
            Math.max(Math.hypot(a.x, a.z), Math.hypot(b.x, b.z)) + link.width,
          ),
        )
      )
        continue;
    }
    input.signal?.throwIfAborted();
    const context = contextFor(piece);
    const result = tables.get(id) ?? await resolveRoad(piece,route);
    if (result.issue) {
      const problem: Issue = { ...result.issue, source };
      issues.push(problem);
      continue;
    }
    const overhead = !plan.heritage.has(id)
      ? planUtilities(
          piece,
          input.map.seed,
          input.streetContextAt ?? input.contextAt,
          grade,
        )
      : undefined;
    if (overhead)
      instances.push(...(await realizeUtilities(input, piece, overhead)));
    const { providerId, meshes, params, contact } = result.asset;
    if (classId === "road") winterRoads?.push({ piece, ...(cuts && { drives: cuts }) });
    // A neighbouring viewer pays only for hubs whose *whole native*
    // clearance might reach its window. Do not guess an angle-dependent
    // cut radius from the centre or cull independent signals/wires with
    // their road. Grading changes Y only. Keep a millimetre of overlap,
    // and never prune the ordinary owner (unwindowed) payload.
    if (input.crop && classId === "junction" && context.region === "russia" &&
        (context.era === undefined || context.era === "modern")) {
      const { min, max } = result.asset;
      const corners = [min.x, max.x].flatMap(x =>
        [min.z, max.z].map(z => offset(at, yaw, x, z)));
      if (!touches(input.crop, expand(boundsOf(corners), 0.001))) continue;
    }
    const fit = grade?.fit(piece, meshes);
    instances.push({
      id,
      source,
      classId,
      providerId,
      meshes: fit?.meshes ?? meshes,
      at: fit?.at ?? at,
      yaw,
      params: fit?.grade
        ? { ...params, grade: Math.max(Number(params.grade ?? 0), fit.grade) }
        : params,
      context,
      ...(contact ? { contact } : {}),
    });
  }
  for (const site of plan.depots) {
    if (inBounds(input.bounds, site.at)) {
      const result = await depotAsset(input, site);
      if (result.issue) issues.push(result.issue);
      else instances.push(result.instance);
    } else if (visible.has(site.id)) {
      const page = owner(site.at);
      dependencies.set(JSON.stringify(page), page);
    }
  }
  if (district.parishes.length) {
    // Preserve the ordinary disjoint road/lot ownership. A cropped owner may
    // have omitted the source span from its current visible packet. In that
    // case only the already admitted candidate can be queried through the
    // same resolver and grade, never a guessed pavement from another page.
    const replacements = new Map<string, readonly Instance[]>();
    for (const lease of district.parishes) {
      const pad = district.instances.find(i => i.id === lease.church.id + ":paving");
      if (!pad) continue;
      const stock = await parishCourt(input,surface,pieces,lease,pad,async (piece) => {
        const built = instances.find(i=>i.id===piece.id);
        if (built || !input.crop) return built;
        const {id,at,yaw,source}=piece;
        const context=(input.streetContextAt??input.contextAt)(at);
        const cuts=drives.get(id),route=cuts?{...piece.route,drives:cuts}:piece.route;
        const verifyLevelBed=grade&&context.wetness&&context.roadWear&&regionalAsphalt(context)&&grade.localBed(piece);
        const result=await input.resolve({id,seed:input.map.seed,classId:"road",route,context,lod:input.lod,
          ...(context.roadWear||context.wetness||(grade&&regionalAsphalt(context))?{routeTransform:{
            x:at.x,z:at.z,yaw,...(grade&&{verticalPostfit:true as const}),...(verifyLevelBed&&{verifyLevelBed:true as const}),
          }}:{}),...(input.signal&&{signal:input.signal})});
        if (result.issue) return;
        const mesh=grade?.fit(piece,result.asset.meshes);
        return {id,source,classId:"road",providerId:result.asset.providerId,at:mesh?.at??at,yaw,
          context,meshes:mesh?.meshes??result.asset.meshes,params:result.asset.params};
      });
      if (stock) replacements.set(pad.id,stock);
    }
    for (const occurrence of district.instances)
      instances.push(...(replacements.get(occurrence.id) ?? [occurrence]));
  } else instances.push(...district.instances);
  reservations.push(...district.reservations);
  if (winterRoads && surface instanceof LandSurface) {
    const snow = snowDrifts(input,surface,winterRoads,[...input.reservations,...reservations]);
    if (snow) instances.push(snow);
  }
  issues.push(...district.issues);
  for (const page of district.dependencies)
    dependencies.set(JSON.stringify(page), page);
  return {
    instances,
    reservations,
    dependencies: [...dependencies.values()],
    issues,
  };
}
