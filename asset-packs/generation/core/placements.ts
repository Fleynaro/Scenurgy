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

type RequiredPlacement = Readonly<{
  obligation: Obligation;
  pivot: XZ;
  request: ResolveRequest;
  at: XYZ;
  yaw: number;
  reservation: Reservation;
  asset: AssetEnvelope;
}>;
type Failed = Readonly<{ obligation: Obligation; issue: Issue }>;
export type RequiredPlan = Readonly<{
  placements: readonly RequiredPlacement[];
  failures: readonly Failed[];
}>;

type Site = Readonly<{ surface: Surface; blocked: readonly Reservation[] }>;
type Environment = (p: XZ, exact: boolean) => Site;
const emptyPlan: RequiredPlan = { placements: [], failures: [] };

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

function bearingSamples(center: XZ, radius: number): readonly XZ[] {
  // A tight ring samples the graded receiving land under an embedded anchor.
  // The entire visual envelope still participates in collision and residency.
  return Array.from({ length: 8 }, (_, i) => ({
    x: center.x + Math.cos((i * Math.PI) / 4) * radius,
    z: center.z + Math.sin((i * Math.PI) / 4) * radius,
  }));
}

function groundFits(p: XZ, corners: readonly XZ[], surface: Surface): number | undefined {
  const radius = Math.max(...corners.map((c) => Math.hypot(p.x - c.x, p.z - c.z)));
  const wet = surface.wetDistance(p);
  if (wet < radius) {
    // Edge and diagonal samples at most 1m apart, with a conservative
    // additional dry margin. This preserves narrow small lots on a riverbank
    // but doesn't let a dry-corner rectangle straddle a narrow water gap.
    for (let i = 0; i < corners.length; ++i) {
      const a = corners[i];
      const b = corners[(i + 1) % corners.length];
      if (!a || !b) return undefined;
      const n = Math.ceil(Math.hypot(a.x - b.x, a.z - b.z));
      if (n > 128) return undefined;
      for (let j = 0; j <= n; ++j) {
        const f = n ? j / n : 0;
        for (const sample of [
          { x: a.x + f * (b.x - a.x), z: a.z + f * (b.z - a.z) },
          { x: a.x + f * (p.x - a.x), z: a.z + f * (p.z - a.z) },
        ])
          if (surface.wetDistance(sample) < 0.55) return undefined;
      }
    }
  }
  const heights = [p, ...corners].map(surface.groundAt);
  const bottom = Math.min(...heights);
  const top = Math.max(...heights);
  if (!Number.isFinite(bottom) || !Number.isFinite(top) || top - bottom > 0.75) return undefined;
  return top;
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
): Promise<RequiredPlan> {
  if (!compiled.obligations.length) return emptyPlan;
  const placements: RequiredPlacement[] = [];
  const failures: Failed[] = [];
  // Exact source pins have precedence over flexible quotas. The two groups
  // retain deterministic author identity ordering, never completion order.
  const obligations = [...compiled.obligations].sort(
    (a, b) => Number(!!a.area) - Number(!!b.area) || b.priority - a.priority || compareId(a, b),
  );
  for (const o of obligations) {
    if (signal?.aborted)
      return { placements: [], failures: [failure(o, "cancelled", "Placement was cancelled.")] };
    const params = exactParameters(compiled, o);
    if (params.issue) {
      failures.push({ obligation: o, issue: params.issue });
      continue;
    }
    const occurrenceSeed =
      1 + Math.floor(dice(compiled.map.seed, JSON.stringify(["required", o.id])) * 2147483646);
    let done = false;
    let declined: Issue | undefined;
    const perAsset = new Map<
      string,
      { asset: AssetEnvelope; issue?: never } | { issue: Issue; asset?: never }
    >();
    for (const point of o.points) {
      if (signal?.aborted) break;
      const { surface, blocked } = siteFor(point, !o.area);
      if (surface.waterAt(point) !== undefined) continue;
      const context = areaContext(compiled.contextAt(point, o.floor), o.need.context);
      const request: ResolveRequest = {
        ...o.need,
        id: o.id,
        seed: occurrenceSeed,
        lod: 2,
        params: params.values,
        context,
      };
      const key = JSON.stringify(Object.entries(context).sort());
      let result = perAsset.get(key);
      if (!result) {
        const geometry = await resolve({
          ...request,
          reserveLods: true,
          ...(signal ? { signal } : {}),
        });
        if (geometry.asset) {
          const { classId, providerId, params, min, max, frontYaw, anchor, bearingRadius } =
            geometry.asset;
          result = {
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
        declined = result.issue;
        // An unregistered class, explicit provider or unsupported control can't
        // become legal by moving the same request somewhere else.
        if (declined.code === "unsupported") break;
        continue;
      }
      const asset = result.asset;
      const yaw = orientation(asset, o.need.yaw ?? 0);
      const pivot = nominal(asset);
      const offset = rotate(pivot, yaw);
      const where = { x: point.x - offset.x, y: 0, z: point.z - offset.z };
      const { bounds, corners } = measure(asset, where, yaw);
      if (o.area && !contained(corners, o.area.points)) continue;
      if (
        blocked.some((r) => overlaps(r.bounds, bounds)) ||
        placements.some((p) => overlaps(p.reservation.bounds, bounds))
      )
        continue;
      const supported = groundFits(
        point,
        asset.bearingRadius === undefined ? corners : bearingSamples(point, asset.bearingRadius),
        surface,
      );
      if (supported === undefined) continue;
      const ground = asset.bearingRadius === undefined ? supported : surface.groundAt(point);
      const at = { ...where, y: ground - pivot.y };
      placements.push({
        obligation: o,
        pivot: point,
        request,
        at,
        yaw,
        reservation: { id: o.id, bounds },
        asset,
      });
      done = true;
      break;
    }
    if (!done)
      failures.push(
        failure(
          o,
          signal?.aborted ? "cancelled" : (declined?.code ?? (o.area ? "budget" : "conflict")),
          signal?.aborted
            ? "Placement was cancelled."
            : (declined?.message ??
                (o.area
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
) {
  const instances: Instance[] = [];
  const dependencies = new Map<string, XZ>();
  const issues = plan.failures.filter((f) => isLocal(bounds, f.obligation)).map((f) => f.issue);
  const reservations = plan.placements
    .filter((p) => touches(p.reservation.bounds, bounds))
    .map((p) => p.reservation);
  for (const p of plan.placements) {
    if (signal?.aborted) break;
    const address = owner(p.pivot);
    if (address.x !== page.x || address.z !== page.z) {
      if (overlaps(p.reservation.bounds, bounds))
        dependencies.set(JSON.stringify(address), address);
      continue;
    }
    const geometry = await resolve({
      ...p.request,
      providerId: p.asset.providerId,
      lod,
      ...(signal ? { signal } : {}),
    });
    if (!geometry.asset) {
      issues.push({ ...geometry.issue, source: p.obligation.source });
      continue;
    }
    const asset = geometry.asset;
    // Stable footprint and pivot remain tied to the canonical recipe.
    // Verify alternate LOD footprints against the admission reservation
    // before publishing rather than introducing silent overlaps.
    const visible = measure(asset, p.at, p.yaw);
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
    instances.push({
      id: p.reservation.id,
      classId: asset.classId,
      providerId: asset.providerId,
      at: p.at,
      yaw: p.yaw,
      meshes: asset.meshes,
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
