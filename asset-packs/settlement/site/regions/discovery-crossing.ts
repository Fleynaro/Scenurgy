import { canonicalHash, deriveSeedDigest, freezeData } from "@scenurgy/contracts";
import { fitFrontierBlocks } from "../../builders/site/frontier";
import type { SiteGeometry } from "../../builders/site/stream";
import { frontierPacketBytes } from "../../builders/site/frontier-resources";
import { frontierSide, type SiteFrontier, type FrontierStation } from "../frontier";
import { directions } from "../lattice";
import { siteBridgeLiftM } from "../model";
import type { Cell } from "../model";
import { roadRise, roadSection, roadSurface } from "../road-profile";
import { includesDiscoveryCell, type DiscoveryScope } from "./discovery-scope";

/** The scoped provider capability, not a newly registered author receipt. */
export const regionalCrossingCapability = "site:PedestrianCrossing";

export interface RegionalCrossingDemand {
  /** Exact dry approach station; direction is toward the other incident region. */
  readonly entrance: Cell;
  /** Optional narrower grade cap. It never relaxes the installed pedestrian profile. */
  readonly gradePermille?: number;
}

export interface TrialStation {
  readonly at: Cell;
  readonly wet: boolean;
  readonly ground: number;
  readonly surface: number;
}

export type RegionalCrossingRefusal = {
  readonly kind: "Refused";
  readonly reason:
    | "Scope"
    | "InvalidSource"
    | "Preserved"
    | "Forbidden"
    | "Closed"
    | "NoCrossing"
    | "Grade"
    | "WaterClearance"
    | "BudgetExceeded"
    | "Stale";
};
export type RegionalCrossingTrial =
  | RegionalCrossingRefusal
  | {
      /** A proposed finite connection. None of these fields is a worker source
       * or a writer ticket, even when both edge geometries agree. */
      readonly kind: "Candidate";
      readonly edgeKey: string;
      readonly digest: string;
      readonly stations: readonly TrialStation[];
      readonly channel: string;
      readonly receipts: readonly { readonly cell: Cell; readonly geometry: SiteGeometry }[];
      readonly samples: number;
      readonly bytes: number;
    };

const no = (reason: RegionalCrossingRefusal["reason"]): RegionalCrossingRefusal => ({
  kind: "Refused",
  reason,
});
const stationKey = ([x, z]: Cell) => [x, z].join(":");

class TrialBudget extends Error {}

function scoutRegionalCrossing(
  scope: DiscoveryScope,
  source: SiteFrontier,
  input: RegionalCrossingDemand,
  signal: AbortSignal,
) {
  const { bounds, edge, blocked } = scope;
  const { axis, cut } = edge;
  const {
    entrance: [x, z],
    gradePermille,
  } = input;
  const entrance: Cell = [x, z];
  if (
    scope.capability !== regionalCrossingCapability ||
    ![x, z].every(Number.isSafeInteger) ||
    !includesDiscoveryCell(bounds, entrance) ||
    (gradePermille !== undefined &&
      (!Number.isSafeInteger(gradePermille) || gradePermille < 0 || gradePermille > 1000))
  )
    return no("Scope");
  // This detached provider is only for a fresh, unoccupied exterior. It
  // cannot infer empty ground from the absence of one sampled stock owner.
  if (source.growth || source.plan.feeders || source.plan.avenue || source.plan.tributary)
    return no("InvalidSource");

  const { cellSize: pitch, size } = source.plan;
  // Do not touch the old surface/seam even in private trial geometry.
  const distance = (n: number) => Math.max(-n, n - (size - 1), 0);
  if (Math.max(...entrance.map(distance)) < 8) return no("Scope");

  const dir = entrance[axis] < cut ? 1 : -1;
  const at = (i: number): Cell => (axis === 0 ? [x + dir * i, z] : [x, z + dir * i]);
  const riverPorts = new Map(
    source.ports
      .filter((port) => port.kind === "river" && port.out[axis] === 0)
      .map((port) => [port.id, port]),
  );
  const route = new Map<string, FrontierStation>();
  const stations: TrialStation[] = [];
  let sampleCount = 0,
    channel: string | undefined,
    exited = false;
  /** Count every provider read, including detail halos, not only the
   * scene positions walked by the dry entrance search. */
  const read = (x0: number, z0: number) => {
    signal.throwIfAborted();
    if (sampleCount === scope.maxSamples) throw new TrialBudget();
    sampleCount++;
    return source.sample(x0, z0);
  };
  try {
    for (let i = 0; ; i++) {
      const point = at(i);
      if (!includesDiscoveryCell(bounds, point)) break;
      if (Math.max(...point.map(distance)) < 8) return no("Scope");
      if (blocked.some((b) => includesDiscoveryCell(b, point))) return no("Closed");
      const s = read(...point);
      if (s.excluded || s.road || s.bridge || (!i && (s.water || s.port))) return no("Closed");
      if (!Number.isFinite(s.y)) return no("InvalidSource");
      if (s.water) {
        if (!s.port || !riverPorts.has(s.port) || (channel && channel !== s.port) || exited)
          return no("NoCrossing");
        // The lower edge of the real stock deck must remain above the
        // retained water stage. This edition does not raise or grade a river.
        if (s.y + 0.02 > siteBridgeLiftM - 0.066) return no("WaterClearance");
        channel = s.port;
      } else if (channel) exited = true;
      else if (s.port) return no("NoCrossing");
      const surface = roadSurface(s.y, s.water);
      const prior = stations.at(-1);
      if (prior) {
        const rise = Math.abs(prior.surface - surface);
        const { deckHalf, pathHalf } = roadSection(pitch);
        const run = pitch - (prior.wet ? deckHalf : pathHalf) - (s.water ? deckHalf : pathHalf);
        if (
          !(run > 0) ||
          rise > roadRise(pitch, prior.wet, s.water) + 1e-8 ||
          (gradePermille !== undefined && rise * 1000 > gradePermille * run)
        )
          return no("Grade");
      }
      // The same stock constructor will cut only inside this parcel's lane
      // and use the exact retained ground values for its supports and cover.
      stations.push({ at: point, wet: s.water, ground: s.y, surface });
      route.set(stationKey(point), { ...s, road: true, bridge: s.water, rock: 0, vegetation: 0 });
      if (exited && (dir === 1 ? point[axis] >= cut : point[axis] < cut)) break;
    }
    const end = stations.at(-1);
    if (
      !channel ||
      !end ||
      end.wet ||
      !exited ||
      !(dir === 1 ? end.at[axis] >= cut : end.at[axis] < cut)
    )
      return no("NoCrossing");
    for (const {
      at: [col, row],
    } of stations)
      for (const [dx, dz] of directions) {
        if (route.has(stationKey([col + dx, row + dz]))) continue;
        const neighbour = read(col + dx, row + dz);
        // The stock constructor would otherwise grow an arm into an already
        // authored street and silently alter both ends of that old junction.
        if (neighbour.road || neighbour.bridge) return no("Closed");
      }
    const cells = new Map<string, Cell>();
    for (const {
      at: [column, row],
    } of stations) {
      const cell: Cell = [Math.floor(column / frontierSide), Math.floor(row / frontierSide)];
      cells.set(stationKey(cell), cell);
    }
    const ordered = [...cells.values()].sort(([a, b], [c, d]) => a - c || b - d);
    if (ordered.length > scope.maxPages || scope.maxBytes < ordered.length * 8192)
      return no("BudgetExceeded");
    return {
      kind: "Scouted" as const,
      channel,
      stations,
      cells: ordered,
      route,
      read,
      samples: () => sampleCount,
    };
  } catch (error) {
    if (error instanceof TrialBudget) return no("BudgetExceeded");
    throw error;
  }
}

/** @param scope - Pinned two-region interest. @param source - Retained terrain.
 * @param input - Exact entry and narrower grade. @param signal - Live reader.
 * @returns Only the thin route and its ordered page addresses, never a new mesh or stock. */
export function readRegionalCrossing(
  scope: DiscoveryScope,
  source: SiteFrontier,
  input: RegionalCrossingDemand,
  signal: AbortSignal,
) {
  const result = scoutRegionalCrossing(scope, source, input, signal);
  if (result.kind === "Refused") return result;
  const { kind, channel, stations, cells } = result;
  return freezeData({ kind, channel, stations, cells, samples: result.samples() });
}

/** @param scope - Canonical incident regions. @param sourceDigest - Original terrain recipe.
 * @param input - Authorized entrance. @param witness - Exact measured route.
 * @returns Stable edge and source-bound route digests, not stock or World authority. */
export async function regionalCrossingIdentity(
  scope: DiscoveryScope,
  sourceDigest: string,
  input: RegionalCrossingDemand,
  witness: { readonly channel: string; readonly stations: readonly TrialStation[] },
) {
  const { axis, lower } = scope.edge;
  // In either delivery order the same incident regions observe this address.
  const edgeKey = await deriveSeedDigest(scope.origin.seed, {
    feature: JSON.stringify([scope.origin.world, scope.origin.frame, scope.origin.catalog]),
    providerVersion: scope.partition,
    purpose: scope.capability,
    candidate: JSON.stringify([axis, lower, input.entrance[axis === 0 ? 1 : 0]]),
  });
  const digest = await canonicalHash({
    scope,
    edgeKey,
    sourceDigest,
    entrance: input.entrance,
    gradePermille: input.gradePermille ?? null,
    channel: witness.channel,
    stations: witness.stations,
  });
  return { edgeKey, digest };
}

/** Plan and build one detached crossing against independently retained terrain.
 * @param scope - Already detached two-region scope. @param source - Retained signed field.
 * @param sourceDigest - Original committed terrain recipe. @param input - Exact entry and grade.
 * @param signal - Request lifetime. @returns A finite, non-publishable stock trial. */
export async function trialRegionalCrossing(
  scope: DiscoveryScope,
  source: SiteFrontier,
  sourceDigest: string,
  input: RegionalCrossingDemand,
  signal: AbortSignal,
): Promise<RegionalCrossingTrial> {
  const trial = scoutRegionalCrossing(scope, source, input, signal);
  if (trial.kind === "Refused") return trial;
  const { channel, stations, cells, route, read, samples } = trial;
  try {
    // Await a host-independent digest before geometry to leave a cancellation
    // checkpoint after the cheap station pass.
    const identity = await regionalCrossingIdentity(scope, sourceDigest, input, trial);
    signal.throwIfAborted();
    // Only local geometry scratch receives this overlay. It is NEVER passed
    // to a signed Worker reader, viewport contact owner, or World writer.
    // The original port, request, signed field and lock remain untouched.
    const scratch: SiteFrontier = {
      ...source,
      sample: (col, row) => route.get(stationKey([col, row])) ?? read(col, row),
    };
    const blocks = fitFrontierBlocks(scratch, cells, scope.maxBytes - cells.length * 4096, signal);
    if (!blocks) return no("BudgetExceeded");
    let bytes = 0;
    const receipts = blocks.map(({ cell, geometry }) => {
      if (!geometry) throw Error("Detached crossing intersects retained geometry");
      const own = stations.filter(
        ({ at: [col, row] }) =>
          Math.floor(col / frontierSide) === cell[0] && Math.floor(row / frontierSide) === cell[1],
      );
      for (const s of own)
        if (
          !geometry.batches.some(({ parts }) =>
            parts.some(({ part }) => part === (s.wet ? "bridge-deck" : "path")),
          )
        )
          throw Error("Detached crossing construction lost a surface family");
      bytes += frontierPacketBytes(geometry);
      return Object.freeze({ cell, geometry });
    });
    if (bytes > scope.maxBytes) return no("BudgetExceeded");
    signal.throwIfAborted();
    return Object.freeze({
      kind: "Candidate",
      ...identity,
      stations: freezeData(stations),
      channel,
      receipts: Object.freeze(receipts),
      samples: samples(),
      bytes,
    });
  } catch (error) {
    if (error instanceof TrialBudget) return no("BudgetExceeded");
    throw error;
  }
}
