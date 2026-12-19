import { streetFronts } from "./street-fronts";
import { streetGroveDestination } from "../urban/grove-destination";
import { streetGuards } from "./street-guards";
import { enclose, raiseCircuits, type Circuits } from "../urban/fortified/lease";
import { fortificationProviders } from "../resolver/fortification";
import { shareWireStock } from "./wire-stock";
import { authoredMeadows } from "../terrain/authored-meadow";
import type {
  Bounds,
  Instance,
  Issue,
  Lod,
  Page,
  PageInput,
  PageJob,
  PageResult,
  Parts,
  Provider,
  Reservation,
  XZ,
} from "../contracts";
import { buildInterior, interiorProviders } from "../interiors";
import { createResolver } from "../resolver";
import {
  buildTerrain,
  caveReservations,
  prepareExcavations,
  surfaceFor,
  surfaceMeshes,
  soilWithInland,
} from "../terrain";
import { buildUrban, routeProviders, streetReservations, streets } from "../urban";
import { sharePageSoil } from "../terrain/aggregate";
import { farGardenPigment } from "../urban/far-garden-pigment";
import { coastalWater } from "../terrain/coastal-water";
import { hits, offset } from "../urban/metric";
import { frontages } from "../urban/frontage";
import { publicWay } from "../urban/sidewalk";
import { streetGrade } from "../urban/street-lift";
import { parkContext, publicParkWalk } from "../urban/amusement/siting";
import { parkCover } from "../urban/amusement/ground-pockets";
import { industrialDriveway, russianVenue, stadiumEntry, venueStreetPiece, type VenueStreet } from "../urban/venue-access";
import { portraits } from "../resolver/vegetation";
import { horizon } from "./horizon";
import { inlandGround, parkReliefScope, requiredGround } from "./inland-ground";
import { LIMITS, owner, pageBounds, sectorBounds, landscapeBounds, apronBounds, boundsOf } from "./geometry";
import { placeRequired, projectRequired, type RequiredPlan } from "./placements";
import { authoredSource, ContextConflict, prepareMap } from "./prepare";
import { compareId, touches } from "./spatial";

type PageOptions = Readonly<{
  providers?: readonly Provider[];
  includeDefaults?: boolean;
  /** Opt-in visual experiment on signed horizon owners only; no authored-map change. */
  horizonEntries?: true;
  /** Disable optional inferred profiles for same-map baseline QA. */
  softDistricts?: boolean;
  /** Disable only optional corner workyards when comparing a signed drawing. */
  industrialCornerBanks?: false;
  /** Compare the exact same original authoring during physical QA. */
  inlandShoulder?: false;
  /** Disable optional, late street façade detail without changing native placement. */
  brezhnevkaStreetRelief?: false;
  /** Disable optional visual steel on native street walk-ups only. */
  khrushchyovkaStreetGuards?: false;
  /** Keep original screened-court ground without changing the lease. */
  screenedCourtFoliage?: false;
  /** Disable only certified public destinations for same-map baseline checks. */
  groveDestinations?: false;
}>;
/** Off-window owners may reject disjoint stock before costly native builds.
 * The worker still clips remaining *whole* occurrences against real faces. */
type LocalJob = Readonly<{
  page: Page;
  lod: Lod;
  horizon?: true;
  apron?: 3 | 5;
  crop?: Bounds;
  /** In-process vector host only: admit the finished optional presentation
   * under the caller's complete wire budget (including metadata and sky).
   * Never serialized, supplied by a map, or allowed to alter the lease. */
  admitStreetFront?: (canonical: PageResult, detailed: PageResult) => boolean;
}>;
const flatBounds: Bounds = { min: { x: 0, z: 0 }, max: { x: 0, z: 0 } };

function bad(page: Page, bounds: Bounds, issues: readonly Issue[]): PageResult {
  return { version: 1, page, bounds, instances: [], dependencies: [], issues };
}

function assertValidAddress(raw: LocalJob): boolean {
  const { page } = raw;
  const lod: number = raw.lod;
  return (
    Number.isSafeInteger(page.x) &&
    Number.isSafeInteger(page.z) &&
    Math.abs(page.x) <= LIMITS.pageIndex &&
    Math.abs(page.z) <= LIMITS.pageIndex &&
    (lod === 0 || lod === 1 || lod === 2) &&
    (raw.apron === undefined ||
      ([3, 5].includes(raw.apron) && !raw.horizon && !raw.crop && lod === 2)) &&
    (!raw.horizon || (lod === 2 && !raw.crop && page.x % 2 === 0 && page.z % 2 === 0)) &&
    (!raw.crop ||
      ([raw.crop.min.x, raw.crop.min.z, raw.crop.max.x, raw.crop.max.z].every(Number.isFinite) &&
        raw.crop.min.x < raw.crop.max.x &&
        raw.crop.min.z < raw.crop.max.z))
  );
}

function bytes(instances: readonly Instance[]): number {
  // Account the backing allocation, not the number of views onto it. Meshes
  // remain worker-owned; transport must copy or transfer only cold buffers.
  const buffers = new Set<ArrayBufferLike>();
  function visit(value: unknown): void {
    if (ArrayBuffer.isView(value)) {
      buffers.add(value.buffer);
    } else if (value && typeof value === "object") {
      for (const member of Object.values(value)) visit(member);
    }
  }
  for (const i of instances) for (const m of i.meshes) visit(m);
  let total = 0;
  for (const b of buffers) total += b.byteLength;
  return total;
}

function packet(address: Page, bounds: Bounds, parts: readonly Parts[]): PageResult {
  const instances = parts
    .flatMap((part) => part.instances)
    .map((i) => {
      if (i.source === undefined) return i;
      const source = authoredSource(i.source);
      return source === i.source ? i : { ...i, source };
    })
    .sort(compareId);
  const dependencies = [
    ...new Map(
      parts.flatMap((part) => part.dependencies).map((p) => [JSON.stringify(p), p]),
    ).values(),
  ].sort((a, b) => a.x - b.x || a.z - b.z);
  const issues = parts
    .flatMap((part) => part.issues)
    .map((i) => (i.source === undefined ? i : { ...i, source: authoredSource(i.source) }));
  if (
    instances.length > LIMITS.instancesPerPage ||
    bytes(instances) > LIMITS.pageBytes ||
    dependencies.length > LIMITS.dependencyPages
  )
    return bad(address, bounds, [
      { code: "budget", message: "Page geometry or owner dependency budget exceeded.", bounds },
    ]);
  if (new Set(instances.map((i) => i.id)).size !== instances.length)
    return bad(address, bounds, [
      { code: "failed", message: "Duplicate native occurrence ownership in page.", bounds },
    ]);
  return { version: 1, page: address, bounds, instances, dependencies, issues };
}

export type PageGeneration = Readonly<{
  page: (job: LocalJob, signal?: AbortSignal) => Promise<PageResult>;
}>;

/**
 * One immutable map per revision. Each page independently reads the same
 * absolute source state. Required placements are immutable after a successful
 * prepass; a cancelled first caller cannot install a partial plan.
 */
export function openVectorGeneration(map: unknown, options: PageOptions = {}): PageGeneration {
  const { issues, prepared } = prepareMap(map);
  const survey = prepared ? prepareExcavations(prepared.map, prepared.featuresFor) : undefined;
  // Unlike the physical terrain halo, complete authored water sources
  // select one optical stock independent of the requested owner tier.
  const optics = prepared ? coastalWater(prepared.map) : undefined;
  const meadow = prepared && authoredMeadows(prepared.map);
  const defaults = options.includeDefaults ?? options.providers === undefined;
  const enclosed = prepared?.map.features.some((f) => f.kind === "area" && !!f.enclosure);
  let circuits: Circuits | undefined;
  const claims = (bounds: Bounds) => circuits?.claims(bounds) ?? [];
  // An apron is normally palette-only, without building resolution. Only
  // authored large planted districts touching the exposed ring need the
  // same already-used park admission as all native pages and survey tiles.
  const plantedAreas = !defaults ? [] : (prepared?.map.features ?? []).flatMap(f =>
    f.kind === "area" && f.role === "district" && f.context?.landUse === "mixed" &&
    f.required?.some(({classId,params})=>classId==="amusement-court" &&
      params?.grounds==="district" && (params.siteGreens===true ||
        (params.bumperCars===true && params.siteGreens!==false))) ? [boundsOf(f.points)] : []);
  const crowns = portraits();
  const resolve = createResolver(
    [
      ...(defaults
        ? [...routeProviders, ...interiorProviders, ...(enclosed ? fortificationProviders : [])]
        : []),
      ...(options.providers ?? []),
    ],
    {
      includeDefaults: defaults,
      ...(prepared?.map.mode === "exterior" && { domain: "exterior" as const }),
    },
  );
  // A cropped page cannot know what section is required across a socket
  // on a distant owner. Mixed drawings therefore keep one geometric section
  // while each era still chooses its own legal recipe, street colour and lots.
  // Inspect the source once per revision, never the changing page window.
  const mixed =
    prepared?.protectedLand &&
    prepared.map.features.some(
      ({ context: c }) =>
        (c?.era !== undefined && c.era !== prepared.map.context?.era) ||
        (c?.tradition !== undefined && c.tradition !== prepared.map.context?.tradition),
    );
  const protection = {
    ...(options.softDistricts !== false && { softDistricts: true as const }),
    ...(defaults && options.industrialCornerBanks !== false && { industrialCornerBanks: true as const }),
    ...(prepared?.protectedLand && { protectedLand: prepared.protectedLand }),
    ...(prepared?.landUseOverlap && { landUseOverlap: prepared.landUseOverlap }),
    ...(prepared?.landUseCovers && { landUseCovers: prepared.landUseCovers }),
    ...(prepared?.quietDensityCovers && { quietDensityCovers: prepared.quietDensityCovers }),
    ...(mixed && {
      streetContextAt(p: XZ) {
        const local = { ...prepared.contextAt(p) };
        delete local.tradition;
        return local;
      },
    }),
  };
  // An observer at one end of a long interchange cannot see an obstruction
  // beyond the opposite end of its own feature halo. Read the same bounded
  // source window at the central owner on every observer. This never calls
  // page(), requests assets or reruns mandatory placement.
  function surveyAt(p: XZ) {
    if (!prepared) throw new Error("Cannot survey an invalid drawing");
    const page = owner(p);
    const map = prepared.forPage(page);
    const surface = surfaceFor(map, survey, optics);
    return {
      ...protection,
      map,
      bounds: pageBounds(page),
      surface,
      reservations: circuits
        ? [...caveReservations(map, surface), ...claims(pageBounds(page))]
        : caveReservations(map, surface),
    };
  }
  // One bounded vector query for the complete transit catchment. This
  // is not page() recursion and never resolves a model or waits on plan().
  let sites: readonly Reservation[] = [];
  function transitAt(bounds: Bounds, reservations = sites) {
    if (!prepared) throw new Error("Cannot survey an invalid drawing");
    const map = prepared.featuresFor(bounds);
    const surface = surfaceFor(map, survey, optics);
    return {
      ...protection,
      map,
      bounds,
      surface,
      reservations: [...caveReservations(map, surface), ...reservations, ...claims(bounds)],
    };
  }
  // Only genuinely authored inland shoulders create a shared authority.
  // Their pure owner census is independent of projected pages and reads
  // the same immutable site-first rights used by the ordinary street pass.
  const inlandSource=prepared&&defaults&&!options.providers?.length&&options.inlandShoulder!==false?prepared:undefined;
  const parkScope=inlandSource?parkReliefScope(inlandSource):undefined;
  const terrainPlans=parkScope&&new WeakMap<RequiredPlan,ReturnType<typeof inlandGround>>();
  function siteLeases(plan:RequiredPlan) {
    return plan.placements.flatMap(p=>p.obligation.streetPriority==="before-local-layout"&&p.service
      ? [p.reservation,p.service.reserve] : [p.reservation]);
  }
  function startInland(required?:RequiredPlan) {
    if(!inlandSource)return;
    const firm=parkScope&&required&&requiredGround(required);
    if(parkScope&&(!firm||!required))return;
    const fixed=firm&&required?siteLeases(required):undefined;
    return inlandGround(inlandSource,(page)=>{
      const bounds=pageBounds(page);
      const at={x:(bounds.min.x+bounds.max.x)/2,z:(bounds.min.z+bounds.max.z)/2};
      const {surface,...source}=surveyAt(at);
      const layout:PageInput & {surveyAt:typeof surveyAt;transitAt:typeof transitAt}={
        ...source,page,lod:1,contextAt:inlandSource.contextAt,surveyAt,
        ...(fixed && {reservations:[...source.reservations,...fixed]}),
        transitAt:fixed?window=>transitAt(window,fixed):transitAt,
        resolve:async()=>{throw new Error("Inland census cannot resolve stock");},
      };
      return {surface,layout};
    },parkScope&&firm?{scope:parkScope,firm}:undefined);
  }
  const legacyInland=!parkScope?startInland():undefined;
  function presentedGround(surface:ReturnType<typeof surfaceFor>,signal?:AbortSignal,required?:RequiredPlan) {
    let inland=legacyInland;
    if(terrainPlans&&required&&!signal?.aborted){
      if(!terrainPlans.has(required))terrainPlans.set(required,startInland(required));
      inland=terrainPlans.get(required);
    }
    return inland?soilWithInland(surface,(x,z)=>inland.knot(x,z,signal),
      p=>inland.apronDetail(p,signal)):surface;
  }


  /** @param reservations - Exact civic and other placements tested in this survey.
   * @param signal - Cancelled page/admission request, never starts a second job.
   * @returns A bounded native host resolver which rechecks the signed road
   * owner; neither provisional planning nor the far page can synthesize a curb. */
  function ingress(reservations: readonly Reservation[], signal?: AbortSignal): VenueStreet {
    const drawing = prepared;
    return async (apron, lod) => {
      const host = apron.industrialStreet ?? apron.stadiumStreet;
      if (!drawing || !host || signal?.aborted) return;
      const contextAt = drawing.contextAt;
      function inspect(point: XZ) {
        const source = surveyAt(point);
        if (streetGrade(source.map, source.surface)) return;
        const input: PageInput = {
          page: owner(point), map: source.map, bounds: source.bounds, lod, resolve,
          contextAt, ...protection,
          reservations: [...source.reservations, ...reservations],
          ...(signal && { signal }),
        };
        const routes = streets({ ...input, surveyAt, transitAt: b => transitAt(b, reservations) }, source.surface);
        const p = venueStreetPiece(apron, routes.pieces);
        return p && !routes.heritage.has(p.id) ? p : undefined;
      }
      const centre = offset(apron.at, apron.yaw, 0, (apron.depth + host.width) / 2);
      const read = inspect(centre);
      if (!read) return;
      const piece = inspect(read.at);
      if (!piece || read.id !== piece.id || JSON.stringify(read.route) !== JSON.stringify(piece.route) ||
          read.yaw !== piece.yaw || read.at.y !== piece.at.y) return;
      const context = (protection.streetContextAt ?? drawing.contextAt)(piece.at);
      if (apron.amusement ? !parkContext(context) : apron.industrialStreet
        ? (context.era !== undefined && context.era !== "modern") || !!context.urbanRelief
        : !russianVenue(context)) return;
      const cut = industrialDriveway(apron, piece);
      if (apron.industrialStreet && !cut) return;
      const route = cut ? {...piece.route, drives:[cut]} : piece.route;
      const road = await resolve({
        id: piece.id, classId: "road", seed: drawing.map.seed, route, context, lod,
        ...(context.roadWear || context.wetness ? { routeTransform: { x: piece.at.x, z: piece.at.z, yaw: piece.yaw } } : {}),
        ...(signal && { signal }),
      });
      if (road.asset?.providerId === "routes:network" &&
          (!cut || road.asset.meshes.some(m=>m.surfaces?.some(r=>r.part.endsWith(".drive-ramp")))))
        return { at: piece.at, yaw: piece.yaw, meshes: road.asset.meshes };
      return undefined;
    };
  }
  /** @param walk - Actual exterior plate envelope after native fitting.
   * @returns Whether this optional modern precinct preserves local land-use intent. */
  function admitsVenue(walk: readonly XZ[]) {
    return walk.every(p => russianVenue(prepared?.contextAt(p))) && !prepared?.protectedLand?.(walk);
  }
  /** @param walk - Actual exterior industrial connector contours in metres.
   * @returns Whether they avoid authored homes, mixed frontage and service plots. */
  function admitsIndustry(walk:readonly XZ[]) {
    return !!prepared && !prepared.protectedLand?.(walk) &&
      !prepared.landUseOverlap?.(walk,["residential","service","mixed"]);
  }
  function admitsAmusement(walk:readonly XZ[]) {
    return !!prepared && publicParkWalk(prepared,walk);
  }
  let prepass: ReturnType<typeof placeRequired> | undefined;
  async function plan(signal?: AbortSignal): ReturnType<typeof placeRequired> {
    if (prepass) {
      const active = prepass;
      const result = await active;
      if (result.failures.some((f) => f.issue.code === "cancelled") && !signal?.aborted) {
        if (prepass === active) prepass = undefined;
        return plan(signal);
      }
      return result;
    }
    if (!prepared) return { placements: [], failures: [] };
    const sampler = prepared;
    const cache = new Map<
      string,
      {
        surface: ReturnType<typeof surfaceFor>;
        authored: readonly Reservation[];
        allStreets: () => readonly Reservation[];
      }
    >();
    function siteFor(p: XZ, exact: boolean) {
      const page = owner(p);
      const key = JSON.stringify(page);
      let site = cache.get(key);
      if (!site) {
        const map = sampler.forPage(page);
        const surface = surfaceFor(map, survey, optics);
        const caves = [...caveReservations(map, surface), ...claims(pageBounds(page))];
        const footprint = {
          ...protection,
          map,
          bounds: pageBounds(page),
          contextAt: sampler.contextAt,
          reservations: caves,
          surveyAt,
        };
        const authored = [
          ...caves,
          ...streetReservations(footprint, surface, { authoredOnly: true, keepStreetSweep: true }),
        ];
        let all: readonly Reservation[] | undefined;
        site = {
          surface,
          authored,
          allStreets: () => (all ??= [...caves, ...streetReservations(footprint, surface)]),
        };
        const oldest = cache.keys().next().value;
        if (cache.size >= 12 && oldest !== undefined) cache.delete(oldest);
        cache.set(key, site);
      }
      return { surface: site.surface, blocked: exact ? site.authored : site.allStreets() };
    }
    // Survey the same original street and parcel rights before inserting a
    // larger park. Use the actual reservation boxes: a diagonal building can
    // lose its whole lease to a clipped park corner even without mesh contact.
    function publicGroundFree(footprint: readonly XZ[], mouth: Bounds, prior: readonly Reservation[]) {
      const body = boundsOf(footprint);
      const bounds = boundsOf([...footprint,mouth.min,mouth.max]);
      const focus = { x: (bounds.min.x + bounds.max.x) * .5, z: (bounds.min.z + bounds.max.z) * .5 };
      const before = transitAt(bounds, prior);
      const layout: PageInput = {...before, page: owner(focus), lod: 2, resolve,
        contextAt: sampler.contextAt, ...(signal && { signal }) };
      const plan = streets({...layout, surveyAt, transitAt: q => transitAt(q, prior)}, before.surface);
      if (plan.paved.some(({run}) => hits(body,run))) return false;
      return !frontages(plan,publicWay(plan,layout,before.surface).layout,before.surface,true)
        .some(parcel => touches(parcel.bounds,body) || touches(parcel.bounds,mouth));
    }
    const work = placeRequired(prepared, siteFor, resolve, signal, defaults,
      async ({ approach, surface, bounds, ground, venue, parkDeck, industryDeck, parkGrounds, reservations }) => {
        if (parkGrounds && !publicGroundFree(parkGrounds, bounds, reservations.slice(0,-2))) return false;
        const signed=ingress(reservations,signal);
        const host=await signed(approach,2);
        const admit=parkDeck ? admitsAmusement : industryDeck ? admitsIndustry : admitsVenue;
        const receiver=parkDeck ? "amusement" : industryDeck ? "industry" : undefined;
        const fit=host&&stadiumEntry(approach,venue,host,surface,bounds,ground,admit,receiver);
        if(!fit)return false;
        const deck=parkDeck ?? industryDeck;
        if(!deck)return true;
        // The pad has a different genuine rim and the streets a different
        // physical course at each LOD. Reject a bad site before reserving
        // it, rather than letting an already visited park disappear nearby.
        for(const lod of [1,0] as const){
          const street=await signed(approach,lod);
          if(!street)return false;
          const slab=await deck(lod);
          if(!slab||!stadiumEntry(approach,slab,street,surface,bounds,ground,admit,receiver))return false;
        }
        return true;
      });
    prepass = work;
    try {
      const result = await work;
      if (result.failures.some((f) => f.issue.code === "cancelled") || signal?.aborted)
        prepass = undefined;
      return result;
    } catch (error) {
      prepass = undefined;
      throw error;
    }
  }
  return {
    async page(job, signal) {
      if (!assertValidAddress(job))
        return bad({ x: 0, z: 0 }, flatBounds, [
          { code: "invalid", message: "Invalid signed page or detail tier." },
        ]);
      const address = job.page;
      const bounds = job.apron
        ? apronBounds(address, job.apron)
        : job.horizon
          ? sectorBounds(address)
          : pageBounds(address);
      const stop = () =>
        bad(address, bounds, [{ code: "cancelled", message: "Page request was cancelled." }]);
      if (signal?.aborted) return stop();
      if (!prepared) return bad(address, bounds, issues);
      // Survey placements and zoning only for the populated window. The
      // apron samples the same signed elevation field, never builds stock.
      const zoningIssues = job.apron ? [] : prepared.zoningIssues(bounds);
      if (zoningIssues.length) return bad(address, bounds, zoningIssues);
      try {
        if (
          (job.horizon || job.apron) &&
          (prepared.map.mode !== "exterior" || !defaults || options.providers?.length)
        )
          return bad(address, bounds, [
            {
              code: "unsupported",
              message: "Distant projection requires the native exterior catalog.",
            },
          ]);
        const map =
          job.horizon || job.apron ? prepared.featuresFor(bounds) : prepared.forPage(address);
        // The whole approach and both contours must agree before any
        // observer, required site, tree or street is allowed to claim land.
        if (enclosed && !circuits) {
          if (!defaults)
            return bad(address, bounds, [
              { code: "unsupported", message: "Enclosures require native exterior stock." },
            ]);
          circuits = enclose(prepared, (b) => {
            const drawing = prepared.featuresFor(b),
              land = surfaceFor(drawing, survey, optics);
            return { surface: land, obstacles: caveReservations(drawing, land) };
          });
        }
        if (circuits?.issues.length) return bad(address, bounds, circuits.issues);
        const request = {
          page: address,
          map,
          bounds,
          lod: job.lod,
          ...protection,
          contextAt: prepared.contextAt,
          resolve,
          ...(signal ? { signal } : {}),
        };
        if (map.mode === "interior") {
          const interior = await buildInterior({ ...request, reservations: [] });
          return signal?.aborted ? stop() : packet(address, bounds, [interior]);
        }
        const surface = surfaceFor(map, survey, optics);
        if (job.apron) {
          const opening=landscapeBounds(address,job.apron);
          const canPaint=plantedAreas.some(b => touches(b,bounds) &&
            (b.min.x < opening.min.x || b.min.z < opening.min.z ||
              b.max.x > opening.max.x || b.max.z > opening.max.z));
          const apronPlan=canPaint||parkScope?.reachesApron(bounds,opening)?await plan(signal):undefined;
          const apronPark=canPaint&&apronPlan
            ? parkCover(apronPlan.placements.flatMap(p=>p.parkGround??[]),bounds) : undefined;
          if (signal?.aborted) return stop();
          const fields = surfaceMeshes(
            bounds,
            presentedGround(surface,signal,apronPlan),
            () => false,
            signal,
            prepared.contextAt,
            true,
            opening,
            apronPark,
          );
          return packet(address, bounds, [
            {
              instances: [
                {
                  id: JSON.stringify(["apron", address.x, address.z, job.apron]),
                  providerId: "generation:apron",
                  classId: "survey",
                  at: { ...bounds.min, y: 0 },
                  yaw: 0,
                  meshes: fields.flatMap((i) => i.meshes),
                },
              ],
              reservations: [],
              dependencies: [],
              issues: [],
            },
          ]);
        }
        const committedPlan = await plan(signal);
        const approvedParkCover=parkCover(committedPlan.placements.flatMap(p=>p.parkGround??[]),bounds);
        // Do not publish an apparently valid survey over a rejected pin.
        if (
          committedPlan.failures.length &&
          (prepared.protectedLand ||
            prepared.map.features.some(
              (f) =>
                f.context?.era === "medieval" ||
                (f.kind === "point" && f.need?.context?.era === "medieval"),
            ))
        ) {
          const local = committedPlan.failures
            .map((f) => f.issue)
            .filter((i) => !i.bounds || touches(i.bounds, bounds));
          if (local.length) return bad(address, bounds, local);
        }
        // Site-first leases protect the short pedestrian connection from newly
        // generated lanes as well as the building itself. Authored routes
        // retain their original corridor; only optional local infill adapts.
        sites = siteLeases(committedPlan);
        const reservations = [...caveReservations(map, surface), ...sites, ...claims(bounds)];
        if (job.horizon) {
          if (signal?.aborted) return stop();
          const level = horizon(
            { ...request, reservations, surveyAt, transitAt },
            surface,
            committedPlan,
            crowns,
            circuits,
            options.horizonEntries === true,
            presentedGround(surface,signal,committedPlan),
            approvedParkCover,
            meadow,
          );
          return packet(address, bounds, [level]);
        }
        // The plaza and the compact legacy approach share a signed native
        // receiver. Recheck after all unrelated site leases are present.
        const venueRoad = ingress(sites, signal);
        const required = await projectRequired(
          committedPlan,
          address,
          bounds,
          job.lod,
          resolve,
          signal,
          defaults ? {
            ground: surface, road: venueRoad,
            admit: admitsVenue, admitAmusement: admitsAmusement, admitIndustry: admitsIndustry,
          } : undefined,
        );
        if (signal?.aborted) return stop();
        // An imported pin and a cropped off-window owner do not own a
        // locally viewed street frontage. Far/survey remain literal stock.
        const gate = defaults && !options.providers?.length && !job.crop && job.lod < 2
          ? job.admitStreetFront : undefined;
        const frontage = gate && options.brezhnevkaStreetRelief !== false ? streetFronts() : undefined;
        const guards = gate && options.khrushchyovkaStreetGuards !== false ? streetGuards() : undefined;
        const gardens: (() => Instance | undefined)[] = [];
        const input: PageInput = {
          ...request,
          ...(gate && options.screenedCourtFoliage !== false && {
            screenedGarden: (i) => { if (gardens.length < 2) gardens.push(i); },
          }),
          ...((frontage || guards) && {
            streetFrontDetail: (item, request, native) => {
              frontage?.nominate(item, request, native);
              guards?.nominate(item, request, native);
            },
          }),
          ...(job.crop && { crop: job.crop }),
          // Every candidate (not just owners in this page) participates in
          // exact road setbacks and vegetation clearance at the border.
          reservations,
        };
        const urban =
          defaults ||
          map.features.some(
            (f) => (f.role === "road" || f.role === "tram") && !f.id.startsWith("~auto:"),
          )
            ? await buildUrban({ ...input, surveyAt, transitAt }, surface,
                committedPlan.placements.flatMap(({obligation}) =>
                  obligation.approach?.industrialStreet ? [obligation.approach] : []))
            : { instances: [], dependencies: [], reservations: [], issues: [] };
        if (signal?.aborted) return stop();
        const actualGround = presentedGround(surface,signal,committedPlan);
        const terrain = await buildTerrain(
          { ...input, reservations: [...input.reservations, ...urban.reservations,
            ...required.reservations.filter(r=>r.id.endsWith(":service"))] },
          actualGround,
          approvedParkCover,
          meadow,
        );
        if (signal?.aborted) return stop();
        // The freshly built land bitmap is page-local. Share it only with
        // surveyed paving that already uses the same opaque soil, leaving
        // cached provider templates, other stock and every UV untouched.
        const terrainOwner = terrain.instances.find(i =>
          i.providerId === "generation:relief" && i.classId === "terrain",
        );
        const groundStock = terrainOwner?.meshes[0]?.surfaceMap;
        const surfaced = { ...urban, instances: sharePageSoil(groundStock, urban.instances) };
        const fields = [required, surfaced, terrain];
        if (circuits) {
          const walls = await raiseCircuits(input, circuits);
          if (walls.issues.length) return bad(address, bounds, walls.issues);
          fields.push(walls);
        }
        const baseline = packet(address, bounds, fields);
        // Keep the award supplemental: a new footway cannot make a whole
        // working page fail its stock budget or change its native roads/trees.
        const pocket = defaults && options.groveDestinations !== false &&
          !options.providers?.length && !baseline.issues.length
            ? await streetGroveDestination(input, actualGround, surfaced, terrain, required)
            : undefined;
        const withPocket = pocket ? packet(address, bounds, [
          ...fields.map(f => f === terrain
            ? { ...f, instances: f.instances.filter(i => !pocket.tufts.has(i.id)) } : f),
          { instances: [pocket.walk, ...pocket.seats], issues: [], dependencies: [], reservations: [] },
        ]) : undefined;
        // Asking the wire gate to compare the same physical packet checks its
        // absolute size without silently spending the separate facade allowance.
        const canonical = withPocket && !withPocket.issues.length &&
          (!gate || gate(withPocket, withPocket)) ? withPocket : baseline;
        const shown = frontage ? await frontage.apply(canonical, bytes, LIMITS.pageBytes, signal) : canonical;
        if (signal?.aborted) return stop();
        const windows = shown !== canonical && gate?.(canonical, shown) ? shown : canonical;
        // The released recesses are admitted first. New rail stock cannot
        // evict them, spend their compaction savings, or alter any old alias.
        const detailed = guards && gate ? await guards.apply(windows, bytes, LIMITS.pageBytes,
          candidate => gate(windows, candidate) && (windows === canonical || gate(canonical, candidate)), signal)
          : windows;
        if (signal?.aborted) return stop();
        // Shading is the last optional refinement. It can never consume
        // a garden, tram or frontage allowance or invalidate a native page.
        const finishSoil = (view: PageResult) => {
          if (input.lod !== 2 || !terrainOwner || view.issues.length)
            return shareWireStock(view);
          const instances = farGardenPigment(view.instances, surfaced.instances, terrainOwner);
          if (instances === view.instances) return shareWireStock(view);
          const coloured = { ...view, instances };
          return shareWireStock(bytes(instances) <= LIMITS.pageBytes && (!gate || gate(coloured, coloured))
            ? coloured : view);
        };
        // Keep previous optional window/rail leases, canonical transport
        // budget and exact source addressing intact on a declined garden.
        if (gate && gardens.length && !detailed.issues.length && detailed.instances.length < LIMITS.instancesPerPage) {
          for (const offer of gardens) {
            if (signal?.aborted) return stop();
            const i = offer();
            if (!i) continue;
            const item = i.source === undefined ? i : { ...i, source: authoredSource(i.source) };
            const instances = [...detailed.instances, item].sort(compareId);
            const candidate = { ...detailed, instances };
            if (bytes(instances) <= LIMITS.pageBytes && gate(detailed, candidate) &&
                (detailed === canonical || gate(canonical, candidate))) return finishSoil(candidate);
          }
        }
        return finishSoil(detailed);
      } catch (error) {
        if (signal?.aborted) return stop();
        if (error instanceof ContextConflict) return bad(address, bounds, [error.issue]);
        return bad(address, bounds, [
          {
            code: "failed",
            message: error instanceof Error ? error.message : "Asset construction failed.",
            bounds,
          },
        ]);
      }
    },
  };
}

export async function generatePage(job: PageJob, signal?: AbortSignal): Promise<PageResult> {
  return openVectorGeneration(job.map).page(job, signal);
}
