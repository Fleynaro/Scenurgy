import { amusementCourt, placeCourt, resolveSite } from "../urban/amusement/court";
import type { Part } from "../urban/amusement/landscape";
import { signedParkGround, type ParkGroundLandscape, type ParkGroundPocket, type SignedParkGround } from "../urban/amusement/ground-pockets";
import { amusementOffers, optionalAmusement, parkContext, publicParkWalk, type FairOffer } from "../urban/amusement/siting";
import { occupies, corners as streetCorners, offset as streetOffset } from "../urban/metric";
import { industrialObligations } from "../urban/industry-siting";
import { stadiumObligations } from "../urban/venue-siting";
import { surveyCourtRoad } from "../urban/sports/siting";
import { courtProviderId } from "../urban/sports/stock";
import { precinctBoundary, russianVenue, stadiumEntry, type VenueStreet } from "../urban/venue-access";
import type {
  Asset,
  Bounds,
  Context,
  Instance,
  Issue,
  Lod,
  Reservation,
  Resolve,
  ResolveRequest,
  Surface,
  Values,
  XYZ,
  XZ,
} from "../contracts";
import { boundsOf, dice, inBounds, owner, pointInPolygon, segmentDistance } from "./geometry";
import type { Obligation, Prepared } from "./prepare";
import { compareId, touches } from "./spatial";

type AssetEnvelope = Omit<Asset, "meshes">;
type Approach = NonNullable<Obligation["approach"]>;
/** A precinct is not leased until the production road and gate both certify its mouth. */
export type QualifyPrecinct = (site: Readonly<{
  approach: Approach;
  surface: Surface;
  bounds: Bounds;
  ground: number;
  venue: Pick<Asset, "meshes"> & { at: XYZ; yaw: number };
  /** District parks are leased only after both more detailed lips resolve. */
  parkDeck?: (lod:0|1)=>Promise<ReturnType<typeof placedSlab>|undefined>;
  /** Industrial gates require their own paved receiving edge at every LOD. */
  industryDeck?: (lod:0|1)=>Promise<(Pick<Asset,"meshes"> & { at: XYZ; yaw: number })|undefined>;
  /** Measured new district programme, before other land uses are reconsidered. */
  parkGrounds?: readonly XZ[];
  reservations: readonly Reservation[];
}>) => Promise<boolean>;

type RequiredPlacement = Readonly<{
  obligation: Obligation;
  pivot: XZ;
  request: ResolveRequest;
  at: XYZ;
  yaw: number;
  reservation: Reservation;
  service?: Readonly<{ reserve: Reservation; ground: number }>;
  /** Quantified color-only ground, from the same exact admitted compound. */
  parkGround?: readonly SignedParkGround[];
  asset: AssetEnvelope;
}>;
type Failed = Readonly<{ obligation: Obligation; issue: Issue }>;
export type RequiredPlan = Readonly<{
  placements: readonly RequiredPlacement[];
  failures: readonly Failed[];
}>;

type Site = Readonly<{
  surface: Surface;
  blocked: readonly Reservation[];
}>;
type Environment = (p: XZ, exact: boolean) => Site;
const emptyPlan: RequiredPlan = { placements: [], failures: [] };

/** @param children - Exact, already validated ride assembly.
 * @returns Its genuine public approach. On the larger grounds this
 * is the open foregate outside the older ride plaza, not the ticket queue. */
function courtSlab(children:readonly Part[]) {
  const stock=(p:Part)=>p.asset.providerId === "base.public-paving";
  return children.find(p => p.key === "park-arrival" && stock(p)) ??
    children.find(p => p.key === "walk" && stock(p));
}

/** Locate a native slab in world coordinates without changing child data. */
function placedSlab(slab:Part, at:XYZ, yaw:number) {
  return { at:{...streetOffset(at,yaw,slab.at.x,slab.at.z),y:at.y+slab.at.y},
    yaw:yaw+slab.yaw, meshes:slab.asset.meshes };
}

function rotate(p: XZ, yaw: number): XZ {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return { x: p.x * c + p.z * s, z: p.z * c - p.x * s };
}

function nominal(asset: AssetEnvelope): XYZ {
  return (
    asset.anchor ?? {
      x: (asset.min.x + asset.max.x) / 2,
      y: asset.min.y,
      z: (asset.min.z + asset.max.z) / 2,
    }
  );
}

function measure(
  asset: AssetEnvelope,
  at: XYZ,
  yaw: number,
): { bounds: Bounds; corners: readonly XZ[] } {
  const corners = [
    { x: asset.min.x, z: asset.min.z },
    { x: asset.max.x, z: asset.min.z },
    { x: asset.max.x, z: asset.max.z },
    { x: asset.min.x, z: asset.max.z },
  ].map((p) => {
    const offset = rotate(p, yaw);
    return { x: at.x + offset.x, z: at.z + offset.z };
  });
  return { bounds: boundsOf(corners), corners };
}

const cross = (a: XZ, b: XZ, c: XZ) => (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);

function opposite(a: number, b: number): boolean {
  return Math.min(a, b) < -1e-7 && Math.max(a, b) > 1e-7;
}

// An oriented footprint may bridge a notch even when its corners are inside.
// Reject proper boundary crossings, keeping equal-border contact permissible.
function contained(corners: readonly XZ[], polygon: readonly XZ[]): boolean {
  for (let i = 0; i < corners.length; ++i) {
    const a = corners[i];
    const b = corners[(i + 1) % corners.length];
    if (!a || !b) return false;
    if (
      !pointInPolygon(a, polygon) ||
      !pointInPolygon({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }, polygon)
    )
      return false;
    for (let j = 0; j < polygon.length; ++j) {
      const c = polygon[j];
      const d = polygon[(j + 1) % polygon.length];
      if (!c || !d) return false;
      if (opposite(cross(a, b, c), cross(a, b, d)) && opposite(cross(c, d, a), cross(c, d, b)))
        return false;
    }
  }
  return true;
}

function overlaps(a: Bounds, b: Bounds): boolean {
  return (
    a.min.x < b.max.x - 1e-6 &&
    b.min.x < a.max.x - 1e-6 &&
    a.min.z < b.max.z - 1e-6 &&
    b.min.z < a.max.z - 1e-6
  );
}

/** First existing reservation intersecting a rotated asset AABB, including an admitted
 * precinct's independent access lane. Keep the original site/placement search order.
 * @param bounds Candidate envelope in world metres.
 * @param blocked Site reservations, in their original deterministic order.
 * @param placements Already admitted candidate owners.
 * @returns The actual first blocking reservation, not the nearest point to the pin. */
function firstOverlap(
  bounds: Bounds, blocked: readonly Reservation[], placements: readonly RequiredPlacement[],
  streetFootprint?: readonly XZ[],
): Reservation | undefined {
  // A long diagonal authored street box can straddle a physically separate
  // park and its trimmed throat. Refine only its known signed sweep; fixed
  // pins, other prior claims, and existing compact parks keep the old path.
  const local = blocked.find((r) => overlaps(r.bounds, bounds) &&
    (!streetFootprint || !r.streetSweep || occupies(streetFootprint,r.streetSweep)));
  if (local) return local;
  for (const p of placements) {
    if (overlaps(p.reservation.bounds, bounds)) return p.reservation;
    if ((p.obligation.approach?.precinct || p.obligation.approach?.sports || p.obligation.approach?.amusement) && p.service &&
        overlaps(p.service.reserve.bounds, bounds)) return p.service.reserve;
  }
  return undefined;
}

function bearingSamples(center: XZ, radius: number): readonly XZ[] {
  // A tight ring samples the graded receiving land under an embedded anchor.
  // The entire visual envelope still participates in collision and residency.
  return Array.from({ length: 8 }, (_, i) => ({
    x: center.x + Math.cos((i * Math.PI) / 4) * radius,
    z: center.z + Math.sin((i * Math.PI) / 4) * radius,
  }));
}

function areaContext(ambient: Context, local?: Context): Context {
  return { ...ambient, ...local };
}

function exactParameters(
  compiled: Prepared,
  o: Obligation,
): { values: Values; issue?: never } | { issue: Issue; values?: never } {
  const f = compiled.map.features.find((item) => item.id === o.source);
  const params = { ...o.need.params };
  if (f?.kind !== "point") return { values: params };
  for (const k of ["width", "depth", "height"] as const)
    if (f[k] !== undefined) {
      if (params[k] !== undefined && params[k] !== f[k]) {
        return {
          issue: {
            code: "conflict",
            source: o.source,
            message: "Pin and asset dimensions disagree for " + k + ".",
          },
        };
      }
      params[k] = f[k];
    }
  return { values: params };
}

function failure(o: Obligation, code: Issue["code"], message: string): Failed {
  return {
    obligation: o,
    issue: {
      source: o.source,
      code,
      message,
      ...(o.area
        ? { bounds: boundsOf(o.area.points) }
        : o.points[0]
          ? { bounds: { min: o.points[0], max: o.points[0] } }
          : {}),
    },
  };
}

function orientation(a: AssetEnvelope, desired: number): number {
  return desired - (a.frontYaw ?? 0);
}

export async function placeRequired(
  compiled: Prepared,
  siteFor: Environment,
  resolve: Resolve,
  signal?: AbortSignal,
  inferIndustry = true,
  qualifyPrecinct?: QualifyPrecinct,
): Promise<RequiredPlan> {
  const inferred = inferIndustry ? [...industrialObligations(compiled), ...stadiumObligations(compiled), ...optionalAmusement(compiled)] : [];
  if (!compiled.obligations.length && !inferred.length) return emptyPlan;
  const placements: RequiredPlacement[] = [];
  const failures: Failed[] = [];
  const authored = compiled.obligations.flatMap(o => {
    if (o.need.classId !== "sports-court") return [o];
    const site = inferIndustry && surveyCourtRoad(compiled, o);
    if (site) return [site];
    failures.push(failure(o, "conflict", "A public sports court needs a compatible drawn district/context and a separate surveyed street entrance."));
    return [];
  });
  // Exact source pins have precedence over flexible quotas. The two groups
  // retain deterministic author identity ordering, never completion order.
  const obligations = [...authored, ...inferred].sort(
    (a, b) => Number(!!a.optional) - Number(!!b.optional) || Number(!!a.area) - Number(!!b.area) || b.priority - a.priority || compareId(a, b),
  );
  for (const o of obligations) {
    // Two surveyed layouts can offer the same civic occurrence. A successful
    // precinct consumes its compact fallback; no second owner can emit it.
    if (o.approach && placements.some(p => p.obligation.id === o.id)) continue;
    if (signal?.aborted)
      return { placements: [], failures: [failure(o, "cancelled", "Placement was cancelled.")] };
    // A free world point or quota has no wall normal or bearing plane.
    // Only a resolved street host may commission its attached oil bracket.
    if (o.need.classId === "wall-oil-lantern") {
      failures.push(
        failure(
          o,
          "unsupported",
          "A wall oil lantern needs a verified facade; use a ground brazier for an independent placement.",
        ),
      );
      continue;
    }
    const isAmusement = o.need.classId === amusementCourt;
    const districtFair = isAmusement && o.area;
    if (isAmusement && compiled.map.mode !== "exterior") {
      failures.push(failure(o, "unsupported", "An amusement court requires an explicit exterior point or district request."));
      continue;
    }
    if (districtFair && (districtFair.role !== "district" || districtFair.context?.landUse !== "mixed")) {
      failures.push(failure(o, "unsupported",
        "A district amusement court requires an explicit mixed-use district and a public sidewalk."));
      continue;
    }
    if (districtFair && !o.optional && districtFair.required?.filter(r => r.classId === amusementCourt)
      .reduce((n,r) => n + (r.count ?? 1),0) !== 1) {
      // The quota is one named civic destination, not repeated stock.
      if (!failures.some(f => f.obligation.source === o.source && f.obligation.need.classId === amusementCourt)) failures.push(failure(o,"unsupported",
        "Request one named amusement court per mixed district, not multiple copies."));
      continue;
    }
    const nativeApproach = !!(o.approach?.precinct || o.approach?.sports || o.approach?.industrialStreet || districtFair);
    const params = exactParameters(compiled, o);
    if (params.issue) {
      failures.push({ obligation: o, issue: params.issue });
      continue;
    }
    if (isAmusement && params.values.grounds === "district" && !districtFair) {
      failures.push(failure(o,"unsupported","District amusement grounds need a surveyed Mixed area and native sidewalk."));
      continue;
    }
    const fixed = o.area ? undefined : compiled.map.features.find((f) => f.id === o.source);
    const wantsTechnology = (o.need.context?.scifi ?? 0) > 0 || (fixed?.context?.scifi ?? 0) > 0;
    const occurrenceSeed =
      1 + Math.floor(dice(compiled.map.seed, JSON.stringify(["required", o.id])) * 2147483646);
    const offers:readonly FairOffer[] = districtFair && inferIndustry
      ? amusementOffers(compiled,o) : o.points.map(point => ({point}));
    let done = false;
    let declined: Issue | undefined;
    const perAsset = new Map<
      string,
      { asset: AssetEnvelope; venueMeshes?: Asset["meshes"]; slab?: Part;
        groundPockets?: readonly ParkGroundPocket[]; groundLandscape?: ParkGroundLandscape; issue?: never } |
      { issue: Issue; asset?: never }
    >();
    for (const offer of offers) {
      if (signal?.aborted) break;
      const approach = offer.approach ?? o.approach;
      const obligation = offer.approach ? { ...o, approach:offer.approach,
        streetPriority:"before-local-layout" as const } : o;
      let point=offer.point;
      let { surface, blocked } = siteFor(point, !o.area || obligation.streetPriority === "before-local-layout");
      if (surface.waterAt(point) !== undefined) {
        if (isAmusement) declined = { code: "conflict", message: "Amusement court pin is in water; choose a dry location." };
        continue;
      }
      const ambient = compiled.contextAt(point, o.floor);
      const context = areaContext(ambient, o.need.context);
      const protectedBy =
        compiled.protectedLand?.([point]) ?? (ambient.era === "medieval" ? o.source : undefined);
      if (
        (protectedBy && context.era !== "medieval") ||
        (context.era === "medieval" && wantsTechnology)
      ) {
        declined = {
          code: "conflict",
          message:
            "Requested " +
            o.need.classId +
            " override conflicts with medieval land from " +
            (protectedBy ?? o.source) +
            ".",
        };
        continue;
      }
      const request: ResolveRequest = {
        ...o.need,
        id: o.id,
        seed: occurrenceSeed,
        lod: 2,
        params: offer.grounds ? { ...params.values, grounds:offer.grounds } : params.values,
        context,
      };
      const contextKey = (c:Context) => JSON.stringify(Object.entries(c).sort());
      const contextSignature = contextKey(context);
      const large = request.params?.grounds === "district";
      const key = large ? contextSignature+":district" : contextSignature;
      if (districtFair && !parkContext(context)) continue;
      let result = perAsset.get(key);
      if (!result) {
        const geometry = await resolveSite({
          ...request,
          reserveLods: true,
          ...(signal ? { signal } : {}),
        }, resolve);
        if (geometry.asset) {
          const { classId, providerId, params, min, max, frontYaw, anchor, bearingRadius } =
            geometry.asset;
          const slab=districtFair && "children" in geometry ? courtSlab(geometry.children) : undefined;
          result = {
            ...(nativeApproach && !("children" in geometry) && { venueMeshes: geometry.asset.meshes }),
            ...(slab && { slab }),
            ...(large && "children" in geometry && geometry.groundPockets && {
              groundPockets:geometry.groundPockets,
            }),
            ...(large && "children" in geometry && geometry.groundLandscape && {
              groundLandscape:geometry.groundLandscape,
            }),
            asset: {
              classId,
              providerId,
              params,
              min,
              max,
              ...(frontYaw !== undefined ? { frontYaw } : {}),
              ...(anchor !== undefined ? { anchor } : {}),
              ...(bearingRadius !== undefined ? { bearingRadius } : {}),
            },
          };
        } else {
          result = geometry;
        }
        perAsset.set(key, result);
      }
      if (!result.asset) {
        declined = protectedBy
          ? {
              ...result.issue,
              message: result.issue.message + " (medieval land from " + protectedBy + ").",
            }
          : result.issue;
        // An unregistered class, explicit provider or unsupported control can't
        // become legal by moving the same request somewhere else.
        if (declined.code === "unsupported") break;
        continue;
      }
      const asset = result.asset;
      const yaw = orientation(asset, offer.approach?.yaw ?? o.need.yaw ?? 0);
      if (offer.approach) {
        const slab=result.slab;
        if(!slab || yaw!==offer.approach.yaw)continue;
        // The procedural wheel cabin dimensions and native walk resolve
        // first. The external gate is derived from that actual walk lip.
        point=streetOffset(offer.approach.at,yaw,0,
          -offer.approach.depth/2-slab.at.z-slab.asset.max.z);
        const here=compiled.contextAt(point,o.floor);
        if(contextKey(areaContext(here,o.need.context))!==contextSignature)continue;
        ({surface,blocked}=siteFor(point,true));
        if(surface.waterAt(point)!==undefined)continue;
      }
      const pivot = nominal(asset);
      const offset = rotate(pivot, yaw);
      const where = { x: point.x - offset.x, y: 0, z: point.z - offset.z };
      const { bounds, corners } = measure(asset, where, yaw);
      if (o.area && !contained(corners, o.area.points)) continue;
      // Measure the rotated native envelope, not an authored radius. A
      // permitted pin just outside a quarter can still overhang the lane.
      const strict = context.era !== "medieval" && compiled.protectedLand?.(corners);
      if (strict) {
        declined = {
          code: "conflict",
          message: asset.providerId + " footprint enters medieval land from " + strict + ".",
        };
        continue;
      }
      const obstruction = firstOverlap(bounds, blocked, placements, large ? corners : undefined);
      if (obstruction) {
        if (isAmusement) declined = { code: "conflict", message:
          "Amusement court footprint overlaps reservation " + obstruction.id + "." };
        continue;
      }
      const profile = surface.bearing?.(
        asset.bearingRadius === undefined ? corners : bearingSamples(point, asset.bearingRadius),
      );
      if (!profile) {
        declined = {
          code: "budget",
          message: "The receiving terrain footprint could not be surveyed within its bound.",
        };
        continue;
      }
      const relief = profile.max - profile.min;
      if (profile.min < -1e-6) {
        if (isAmusement) declined = { code: "conflict", message:
          "Amusement court footprint extends below the receiving ground datum." };
        continue;
      }
      // The generic terrain gate rejects more than 75 cm of relief. The
      // shared ticket landing is more restrictive: even 1 cm matters.
      if (relief > (isAmusement ? 0.01 : 0.75)) {
        if (isAmusement) declined = { code: "conflict", message:
          "Amusement court footprint exceeds the 10 mm surveyed relief limit (" +
          String(Math.ceil(relief * 1000)) + " mm, rounded up)." };
        continue;
      }
      if (isAmusement && compiled.landUseOverlap?.(corners, ["service", "industrial"])) {
        declined = { code: "conflict", message:
          "Amusement court footprint crosses into service or industrial land." };
        continue;
      }
      const ground = asset.bearingRadius === undefined ? profile.max : surface.groundAt(point);
      const at = { ...where, y: ground - pivot.y };
      let service: RequiredPlacement["service"];
      if (approach) {
        const stub = approach;
        const loop = stub.precinct || stub.amusement ? precinctBoundary(stub) :
          streetCorners(stub.at, stub.yaw, stub.width, stub.depth);
        if (stub.industrialStreet) {
          const throat=streetCorners(stub.at,stub.yaw,stub.width,stub.depth-.16);
          if (!o.area || !contained(loop,o.area.points) ||
              compiled.protectedLand?.(loop) ||
              compiled.landUseOverlap?.(loop,["residential","service","mixed"]) ||
              firstOverlap(boundsOf(throat),blocked,placements,throat)) continue;
        }
        if(stub.amusement) {
          const throat=streetCorners(stub.at,stub.yaw,stub.width,stub.depth-.42);
          if (!districtFair || !contained(loop,districtFair.points) ||
              !publicParkWalk(compiled,loop) || !publicParkWalk(compiled,corners) ||
              firstOverlap(boundsOf(throat),blocked,placements,large ? throat : undefined)) continue;
        }
        const y = surface.bearing?.(loop);
        if (!y || y.min < -1e-6 || y.max - y.min > 0.2 || Math.abs(y.max - ground) > 0.2)
          continue;
        // Trim epsilon keeps the positive contact with the existing kerb
        // without telling the street planner to remove the road itself.
        const reserve = { id: o.id + ":service", bounds: boundsOf(loop) };
        if (placements.some(p=>overlaps(p.reservation.bounds,reserve.bounds) ||
          (nativeApproach && p.service && overlaps(p.service.reserve.bounds,reserve.bounds)))) continue;
        if (nativeApproach) {
          const meshes = result.venueMeshes;
          const venue = stub.amusement && result.slab ? placedSlab(result.slab,at,yaw)
            : meshes ? {at,yaw,meshes} : undefined;
          if (!venue || !qualifyPrecinct || !await qualifyPrecinct({
            approach: stub, surface, bounds: reserve.bounds, ground: y.max,
            venue,
            ...(stub.amusement && large && {parkGrounds:corners}),
            ...(stub.industrialStreet && {industryDeck: async (lod:0|1) => {
              const detail = await resolveSite({...request, providerId:asset.providerId, lod,
                ...(signal && {signal})}, resolve);
              return detail.asset && "meshes" in detail.asset ? {at,yaw,meshes:detail.asset.meshes} : undefined;
            }}),
            ...(stub.amusement && {parkDeck: async (lod:0|1) => {
              if (large && result.slab) {
                // Rebuild the signed exterior path at the requested detail,
                // not another whole café, tree cohort and complete park. The
                // exact compound is still resolved in normal page projection.
                const slab=result.slab;
                const next=await resolve({
                  id:"court:"+slab.key+":"+request.id,classId:slab.asset.classId,
                  providerId:slab.asset.providerId,params:slab.asset.params,seed:request.seed,lod,context,
                  ...(signal && {signal}),
                });
                if (!next.asset ||
                    Math.abs(next.asset.max.z-slab.asset.max.z)>1e-4 ||
                    Math.abs(next.asset.max.y-slab.asset.max.y)>1e-4) return;
                return placedSlab({...slab,asset:next.asset},at,yaw);
              }
              const detail=await resolveSite({...request,providerId:asset.providerId,lod,
                ...(signal && {signal})},resolve);
              const walk="children" in detail ? courtSlab(detail.children) : undefined;
              return walk ? placedSlab(walk,at,yaw) : undefined;
            }}),
            reservations: [...placements.flatMap(p => p.service
              ? [p.reservation,p.service.reserve] : [p.reservation]), { id:o.id,bounds },reserve],
          })) continue;
          if (signal?.aborted) break;
        }
        service = { reserve, ground: y.max };
      }
      const parkGround = large && service && approach?.amusement && (result.groundPockets || result.groundLandscape)
        ? signedParkGround(o.id,result.groundPockets??[],at,yaw,corners,result.groundLandscape) : undefined;
      placements.push({
        obligation,
        pivot: point,
        request,
        at,
        yaw,
        reservation: { id: o.id, bounds },
        ...(service && { service }),
        ...(parkGround?.length && { parkGround }),
        asset,
      });
      done = true;
      break;
    }
    if (!done && !o.optional)
      failures.push(
        failure(
          o,
          signal?.aborted ? "cancelled" : (declined?.code ?? (o.area && !districtFair ? "budget" : "conflict")),
          signal?.aborted
            ? "Placement was cancelled."
            : (declined?.message ??
                (districtFair ? "No dry mixed-district footprint and native public sidewalk can support this amusement court."
                  : o.approach?.sports ? "No independent dry pedestrian entry to the public sports court." : o.area
                  ? "No valid placement within the bounded candidate set."
                  : "Pinned footprint conflicts with the terrain, water or another reservation.")),
        ),
      );
  }
  return { placements, failures };
}

function isLocal(bounds: Bounds, o: Obligation): boolean {
  return o.area
    ? touches(boundsOf(o.area.points), bounds)
    : o.points.some((p) => inBounds(bounds, p));
}

export async function projectRequired(
  plan: RequiredPlan,
  page: XZ,
  bounds: Bounds,
  lod: Lod,
  resolve: Resolve,
  signal?: AbortSignal,
  entrance?: Readonly<{ ground: Surface; road: VenueStreet; admit: (walk: readonly XZ[]) => boolean;
    admitAmusement: (walk:readonly XZ[])=>boolean;
    admitIndustry: (walk:readonly XZ[])=>boolean }>,
) {
  const instances: Instance[] = [];
  const dependencies = new Map<string, XZ>();
  const issues = plan.failures.filter((f) => isLocal(bounds, f.obligation)).map((f) => f.issue);
  const reservations = plan.placements.flatMap((p) =>
    [p.reservation, ...(p.service ? [p.service.reserve] : [])].filter(r=>touches(r.bounds,bounds)),
  );
  for (const p of plan.placements) {
    if (signal?.aborted) break;
    const address = owner(p.pivot);
    if (address.x !== page.x || address.z !== page.z) {
      if (overlaps(p.reservation.bounds, bounds) || (p.service && overlaps(p.service.reserve.bounds, bounds)))
        dependencies.set(JSON.stringify(address), address);
      continue;
    }
    const geometry = await resolveSite({
      ...p.request,
      providerId: p.asset.providerId,
      lod,
      ...(signal ? { signal } : {}),
    }, resolve);
    if (!geometry.asset) {
      issues.push({ ...geometry.issue, source: p.obligation.source });
      continue;
    }
    // Stable footprint and pivot remain tied to the canonical recipe.
    // Verify alternate LOD footprints against the admission reservation
    // before publishing rather than introducing silent overlaps.
    const visible = measure(geometry.asset, p.at, p.yaw);
    const dx = Math.max(
      p.reservation.bounds.min.x - visible.bounds.min.x,
      visible.bounds.max.x - p.reservation.bounds.max.x,
    );
    const dz = Math.max(
      p.reservation.bounds.min.z - visible.bounds.min.z,
      visible.bounds.max.z - p.reservation.bounds.max.z,
    );
    if ((dx > 0.08 || dz > 0.08) && lod !== 2) {
      issues.push({
        code: "failed",
        message: "This level of detail protrudes outside the approved footprint.",
        source: p.obligation.source,
        bounds: visible.bounds,
      });
      continue;
    }
    if ("children" in geometry) {
      const approach=p.obligation.approach, service=p.service;
      const children=placeCourt(geometry.children,p.request,p.at,p.yaw,p.obligation.source);
      if(approach?.amusement){
        const slab=courtSlab(geometry.children);
        if(entrance && service && slab){
          const host=await entrance.road(approach,lod);
          const gate=host && stadiumEntry(approach,placedSlab(slab,p.at,p.yaw),
            host,entrance.ground,service.reserve.bounds,service.ground,entrance.admitAmusement,"amusement");
          if(gate){
            instances.push({id:service.reserve.id,source:p.obligation.source,classId:"public-paving",
              providerId:"base.public-paving",at:{...approach.at,y:service.ground},yaw:approach.yaw,
              meshes:gate.meshes,params:{amusementApproach:true,width:approach.width,depth:approach.depth,rise:gate.rise}},...children);
            continue;
          }
        }
        if (!p.obligation.optional) issues.push({code:"conflict",source:p.obligation.source,
          message:"The amusement court no longer meets its native sidewalk at this detail."});
        continue;
      }
      instances.push(...children);
      continue;
    }
    const asset = geometry.asset;
    if (p.service && p.obligation.approach) {
      const { reserve, ground } = p.service;
      const approach = p.obligation.approach;
      const { at, yaw, width, depth } = approach;
      const connectedStock = approach.sports ? asset.providerId === courtProviderId :
        p.obligation.optional && asset.providerId === "buildings.stadium";
      const industrial = !!approach.industrialStreet;
      const venue = entrance && p.obligation.streetPriority === "before-local-layout" &&
        (industrial || (approach.stadiumStreet && connectedStock && russianVenue(p.request.context)))
        ? await entrance.road(approach, lod) : undefined;
      const fitted = venue && entrance && stadiumEntry(
        approach, { at: p.at, yaw: p.yaw, meshes: asset.meshes }, venue,
        entrance.ground, reserve.bounds, ground, industrial ? entrance.admitIndustry : entrance.admit,
        industrial ? "industry" : undefined,
      );
      if (fitted) instances.push({
        id: reserve.id, source: p.obligation.source,
        classId: "public-paving", providerId: "base.public-paving",
        at: { ...at, y: ground }, yaw, meshes: fitted.meshes,
        params: { width, depth, rise: fitted.rise, fittedVenue: true,
          ...(approach.precinct && { publicMouth: approach.precinct.mouth }),
          ...(approach.sports && { sportsApproach: true }),
          ...(industrial && { industrialApproach: true }) },
      });
      else {
        // A broad civic site has no detached or optimistic mesh fallback.
        // If a later saved projection cannot certify the same two lips, do
        // not present an isolated arena as an accessible civic precinct.
        if (approach.precinct || approach.sports || industrial) {
          if (approach.sports) issues.push({ code: "conflict", source: p.obligation.source,
            message: "The native sports-court walkway is no longer supported at this detail." });
          continue;
        }
        const stub = await resolve({
          id: reserve.id, classId: "public-paving", providerId: "base.public-paving",
          seed: p.request.seed, lod, params: { width, depth, rise: 0.12 },
          ...(p.request.context && { context: p.request.context }),
          ...(signal && { signal }),
        });
        if (stub.issue) {
          issues.push({ ...stub.issue, source: p.obligation.source });
          continue;
        }
        instances.push({
          id: reserve.id, source: p.obligation.source,
          classId: stub.asset.classId, providerId: stub.asset.providerId,
          at: { ...at, y: ground }, yaw, meshes: stub.asset.meshes, params: stub.asset.params,
        });
      }
    }
    instances.push({
      id: p.reservation.id,
      classId: asset.classId,
      providerId: asset.providerId,
      at: p.at,
      yaw: p.yaw,
      meshes: asset.meshes,
      ...(asset.contact ? { contact: asset.contact } : {}),
      ...(lod < 2 && asset.outlets?.length ? { outlets: asset.outlets } : {}),
      source: p.obligation.source,
      params: asset.params,
      ...(p.request.context ? { context: p.request.context } : {}),
    });
  }
  return { instances, reservations, dependencies: [...dependencies.values()], issues };
}

// A geometric helper for exact/near placement tests and follow-on hosts.
export function boundaryDistance(point: XZ, polygon: readonly XZ[]): number {
  return polygon.reduce((d, a, i) => {
    const b = polygon[(i + 1) % polygon.length];
    return b ? Math.min(d, segmentDistance(point, a, b)) : d;
  }, Infinity);
}
