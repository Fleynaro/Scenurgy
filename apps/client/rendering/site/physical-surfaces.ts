import { Ray } from "@babylonjs/core/Culling/ray";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import {
  siteRangeBehavior,
  siteFlights,
  checkInteriorReceipt,
  type SiteFlight,
  type SiteStepBody,
} from "@scenurgy/settlement-pack";
import type {
  SiteBatch,
  SiteGeometry,
  SitePartRange,
  SitePlan,
  SitePoint,
} from "@scenurgy/settlement-pack";

/** Exact frame-local native mesh for one stock owner. Natural cover shares its ground owner. */
export interface SiteContactSource {
  readonly owner: string | null;
  readonly positions: Float32Array;
  readonly indices: Uint16Array | Uint32Array;
}
interface OpaqueRange {
  readonly batch: SiteBatch;
  readonly range: SitePartRange;
  readonly min: Vector3;
  readonly max: Vector3;
}
interface StepBody {
  readonly source: SiteContactSource;
  readonly lower: boolean;
  readonly proof: SiteFlight;
}
const steps = new WeakMap<SiteSurfaces, readonly StepBody[]>();

/** @param surfaces - Exact readback result and assembled contact objects.
 * @param plan - Current retained host frame.
 * @returns Trusted partitions only. Appending names or serializing a
 * surface list can never grant a measured stair capability. */
export function stepBodies(surfaces: SiteSurfaces, plan: SitePlan) {
  const rows = steps.get(surfaces);
  if (rows && fromSurvey.get(surfaces)?.plan !== plan) throw Error("Stale stair lease");
  return rows;
}

export interface SiteSurfaces {
  readonly contacts: readonly SiteContactSource[];
  /** Resolve the closest actual opaque interface along an actor's bounded sight ray.
   * @param from - Eye point. @param direction - Local direction, normalized at the boundary.
   * @param range - Finite sensor distance in metres. @returns Exact construction attribution. */
  inspect(from: SitePoint, direction: SitePoint, range: number): SitePartRange | null;
}

// A scene crossing is stricter than ordinary inspection. Preserve the
// issuing pair by identity, not a caller-controlled claim on the receipt.
const fromSurvey = new WeakMap<
  SiteSurfaces,
  { geometry: SiteGeometry; plan: Pick<SitePlan, "placed" | "size" | "cellSize"> }
>();
/** @param surfaces - Read-back lease. @param plan - Exact owner. @param geometry -
 * Actual retained packet. @returns Whether this particular receipt served both. */
export function sameSurvey(
  surfaces: SiteSurfaces,
  plan: SitePlan,
  geometry: SiteGeometry,
): boolean {
  const proof = fromSurvey.get(surfaces);
  return proof?.geometry === geometry && proof.plan === plan;
}

/** Extract only explicitly nominated rigid/opaque construction faces. A near/far discrepancy
 * cannot silently change mechanics; only the exact near representation authorizes this viewer.
 * Rendering indices and owner bounds do not by themselves assert solidity or survey coverage.
 * @param geometry - Trusted recipe realization with a complete row receipt.
 * @param plan - Independently retained committed snapshot.
 * @param signal - Lifetime fence, including between cooperative slices.
 * @param pause - Yield to paint/input between bounded CPU batches; absent in synchronous tests.
 * @param maxContactBytes - Optional total attributed native input under a page reservation.
 * @returns Scoped attributed triangles or undefined if membership, resources or coverage fail. */
export async function readSiteSurfaces(
  geometry: SiteGeometry,
  plan: Pick<SitePlan, "placed" | "size" | "cellSize">,
  signal: AbortSignal,
  pause?: () => Promise<void>,
  maxContactBytes?: number,
): Promise<SiteSurfaces | undefined> {
  return readIndexedSurfaces(geometry, plan, signal, true, pause, maxContactBytes);
}

/** Checked local stock has one nominated owner and does not fabricate a
 * ground mesh. The signed surrounding ground must be read separately by its
 * own authoritative source. Ordinary Site reads still require that owner. */
export function readPlacedStockSurfaces(
  geometry: SiteGeometry,
  item: SitePlan["placed"][number],
  signal: AbortSignal,
  maxContactBytes: number,
) {
  if (geometry.coverage.size !== 1 || geometry.owners.length !== 1)
    return Promise.resolve(undefined);
  return readIndexedSurfaces(
    geometry,
    { size: 1, cellSize: geometry.coverage.cellSize, placed: [item] },
    signal,
    false,
    undefined,
    maxContactBytes,
  );
}

async function readIndexedSurfaces(
  geometry: SiteGeometry,
  plan: Pick<SitePlan, "placed" | "size" | "cellSize">,
  signal: AbortSignal,
  requireGround: boolean,
  pause?: () => Promise<void>,
  maxContactBytes?: number,
): Promise<SiteSurfaces | undefined> {
  type Group = string | null | SiteStepBody;
  const c = geometry.coverage,
    owners = new Set(plan.placed.map((p) => p.id)),
    areas = new Map<Group, { positions: number[]; indices: number[] }>(),
    opaque: OpaqueRange[] = [];
  if (
    (requireGround && geometry.detail !== "near") ||
    c.size !== plan.size ||
    c.cellSize !== plan.cellSize ||
    c.firstRow !== 0 ||
    c.endRow !== plan.size ||
    geometry.owners.length !== owners.size ||
    new Set(geometry.owners.map((o) => o.id)).size !== owners.size ||
    geometry.owners.some((o) => !owners.has(o.id))
  )
    return;
  const count = geometry.batches.reduce((sum, b) => sum + b.indices.length / 3, 0);
  // This local viewer activates every nominated solid or none. Never skip a body to fit a quota.
  if (count < 1 || count > 600_000 || geometry.batches.length > 512) return;
  if (requireGround) checkInteriorReceipt(geometry, plan);
  const measured = requireGround ? siteFlights(geometry, plan) : undefined;
  let processed = 0,
    nextYield = 4096;
  for (const batch of geometry.batches) {
    const map = new Map<Group, Map<number, number>>();
    let end = 0;
    for (const part of batch.parts) {
      signal.throwIfAborted();
      if (
        part.firstFace !== end ||
        !Number.isSafeInteger(part.faceCount) ||
        part.faceCount <= 0 ||
        (part.owner !== null && !owners.has(part.owner))
      )
        return;
      end = part.firstFace + part.faceCount;
      if (end > batch.indices.length / 3) return;
      const behavior = siteRangeBehavior(batch, part);
      const flight = measured?.member(part);
      if (flight && (!behavior.solid || !behavior.opaque || part.owner !== flight.flight.owner))
        return;
      // Split by physical membership, not by host name. The upper panel
      // appears exactly once even though it is both a room and a landing.
      const id = flight ?? part.owner;
      if (!behavior.solid && !behavior.opaque) continue;
      const min = new Vector3(Infinity, Infinity, Infinity),
        max = new Vector3(-Infinity, -Infinity, -Infinity);
      let group = areas.get(id),
        lookup = map.get(id);
      if (behavior.solid) {
        if (!group) {
          group = { positions: [], indices: [] };
          areas.set(id, group);
        }
        if (!lookup) {
          lookup = new Map();
          map.set(id, lookup);
        }
      }
      for (let face = part.firstFace; face < end; face++) {
        if (processed++ >= nextYield) {
          nextYield += 4096;
          if (pause) await pause();
          signal.throwIfAborted();
        }
        for (let k = 0; k < 3; k++) {
          const j = batch.indices[3 * face + k];
          if (j === undefined) return;
          const x = batch.positions[3 * j],
            y = batch.positions[3 * j + 1],
            z = batch.positions[3 * j + 2];
          if (
            x === undefined ||
            y === undefined ||
            z === undefined ||
            !Number.isFinite(x) ||
            !Number.isFinite(y) ||
            !Number.isFinite(z)
          )
            return;
          if (behavior.opaque) {
            min.x = Math.min(min.x, x);
            min.y = Math.min(min.y, y);
            min.z = Math.min(min.z, z);
            max.x = Math.max(max.x, x);
            max.y = Math.max(max.y, y);
            max.z = Math.max(max.z, z);
          }
          if (behavior.solid && group && lookup) {
            let dst = lookup.get(j);
            if (dst === undefined) {
              dst = group.positions.length / 3;
              group.positions.push(x, y, z);
              lookup.set(j, dst);
            }
            group.indices.push(dst);
          }
        }
      }
      if (behavior.opaque) opaque.push({ batch, range: part, min, max });
    }
    if (end * 3 !== batch.indices.length) return;
  }
  signal.throwIfAborted();
  if (requireGround ? !areas.has(null) : areas.has(null) || areas.size !== 1) return;
  // Enforce the SAME width decision for each owner before allocating any
  // native input. A duplicate index in two owners really is two charges.
  if (maxContactBytes !== undefined) {
    if (!Number.isSafeInteger(maxContactBytes) || maxContactBytes < 0) return;
    let bytes = 0;
    for (const g of areas.values()) {
      bytes += g.positions.length * 4 + g.indices.length * (g.positions.length / 3 > 65535 ? 4 : 2);
      if (bytes > maxContactBytes) return;
    }
  }
  const bodies: StepBody[] = [];
  const contacts = Array.from(areas, ([id, g]) => {
    const source: SiteContactSource = {
      owner: typeof id === "object" && id !== null ? id.flight.owner : id,
      positions: Float32Array.from(g.positions),
      indices:
        g.positions.length / 3 > 65535 ? Uint32Array.from(g.indices) : Uint16Array.from(g.indices),
    };
    if (typeof id === "object" && id !== null)
      bodies.push(Object.freeze({ proof: id.flight, source, lower: id.lower }));
    return source;
  });
  if (measured && bodies.length !== 2 * measured.flights.length) return;
  const surfaces: SiteSurfaces = {
    contacts,
    inspect(from, direction, range) {
      if (
        signal.aborted ||
        !Number.isFinite(range) ||
        range <= 0 ||
        range > 512 ||
        !from.every(Number.isFinite) ||
        !direction.every(Number.isFinite)
      )
        return null;
      const magnitude = Math.hypot(...direction);
      if (!(magnitude > 1e-10) || !Number.isFinite(magnitude)) return null;
      const ray = new Ray(
          new Vector3(...from),
          new Vector3(...direction).scaleInPlace(1 / magnitude),
          range,
        ),
        a = new Vector3(),
        b = new Vector3(),
        c = new Vector3();
      let closest = range,
        winner: SitePartRange | null = null;
      for (const record of opaque) {
        if (!ray.intersectsBoxMinMax(record.min, record.max)) continue;
        const { batch, range: part } = record;
        const read = (face: number, v: Vector3) => {
          const i = 3 * Number(batch.indices[face]);
          v.set(
            Number(batch.positions[i]),
            Number(batch.positions[i + 1]),
            Number(batch.positions[i + 2]),
          );
        };
        for (
          let end = 3 * (part.firstFace + part.faceCount), i = 3 * part.firstFace;
          i < end;
          i += 3
        ) {
          read(i, a);
          read(i + 1, b);
          read(i + 2, c);
          const hit = ray.intersectsTriangle(a, b, c);
          if (hit && hit.distance >= 0.025 && hit.distance < closest) {
            winner = part;
            closest = hit.distance;
            ray.length = closest;
          }
        }
      }
      return winner;
    },
  };
  fromSurvey.set(surfaces, { geometry, plan });
  if (bodies.length) steps.set(surfaces, Object.freeze(bodies));
  return surfaces;
}
