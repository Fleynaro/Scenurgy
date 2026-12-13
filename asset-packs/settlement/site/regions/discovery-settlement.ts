import {
  canonicalHash,
  canonicalJson,
  decodeBoundedJson,
  defaultInputLimits,
  deriveSeedDigest,
  freezeData,
} from "@scenurgy/contracts";
import { itemKey, noise } from "../lattice";
import { frontierSide, type FrontierStation, type SiteFrontier } from "../frontier";
import type { Cell, SiteStyle } from "../model";
import { roadRise, roadSection } from "../road-profile";
import { planDistricts } from ".";
import {
  regionalVersion,
  type FrontageZone,
  type RegionContext,
  type RegionKit,
  type StreetPlot,
} from "./contracts";
import { discoverySide, includesDiscoveryCell, type DiscoveryScope } from "./discovery-scope";
import { frontageEarthworkLimit, suppliesDryFrontage, verifyDistricts, visitPad } from "./plots";

export const regionalSettlementCapability = "site:RegionalSettlement";

/** Abstract usage, physical preference and maximum occupancy, not plot coordinates. */
export interface RegionalSettlementDemand {
  readonly type: string;
  readonly count: Cell;
  readonly floors?: Cell;
  readonly style?: SiteStyle;
  /** Narrower ungraded ground slope in per mille, never a relaxation. */
  readonly maxGroundGradePermille?: number;
}

/** Scopes charge measured candidate pages, not generated chunks. Readbacks
 * include an exact count of dry, wet and protected stations in the scout box. */
export interface SettlementTerrain {
  readonly stations: number;
  /** Independent provider reads, excluding boxes/seams denied before sampling. */
  readonly sampled: number;
  readonly dry: number;
  readonly wet: number;
  readonly protected: number;
  readonly testedSpines: number;
  readonly gradeLimitedSpines: number;
}

/** These alternatives are mutually exclusive and cannot enter a signed page
 * reader. A `front` is a measured approach on the proposed spine, not an
 * already committed connection or a pass from a native avatar. */
export interface SettlementAlternative {
  readonly id: string;
  readonly entrance: Cell;
  readonly spine: readonly Cell[];
  /** Prospective level bearing; no mark is applied to the retained terrain. */
  readonly bearingM: number;
  /** Largest admissible hypothetical cut/fill under the dry corridor. */
  readonly earthworkM: number;
  readonly plots: readonly StreetPlot[];
  /** Station union of route/shoulders and complete foundation aprons. */
  readonly footprintStations: number;
  readonly pages: readonly Cell[];
  /** Existing stock verifier's conservative charge including contact input;
   * not wire bytes or a claim that these pages have been materialized. */
  readonly measuredStockBytes: number;
}

export type SettlementRefusal =
  | {
      readonly kind: "Refused";
      readonly reason:
        | "Scope"
        | "Preserved"
        | "Forbidden"
        | "InvalidSource"
        | "Stale"
        | "UnsupportedRole";
    }
  | {
      readonly kind: "Unresolved";
      readonly reason:
        | "UnsupportedRole"
        | "BudgetExceeded"
        | "NoCheckedAlternative"
        | "IncompleteContext";
      readonly at?: Cell;
      readonly terrain?: SettlementTerrain;
    };
export type RegionalSettlementTrial =
  | SettlementRefusal
  | {
      readonly kind: "Proposed";
      readonly edgeKey: string;
      readonly digest: string;
      readonly terrain: SettlementTerrain;
      readonly alternatives: readonly SettlementAlternative[];
    };
type Proposal = Extract<RegionalSettlementTrial, { kind: "Proposed" }>;

// A short axial spine offers enough premises for a hamlet fragment, not a
// city. Search at most four candidates and certify at most two alternatives.
const minBearing = 4;
const maxBearing = 7;
const maxCandidates = 4;
const maxAlternatives = 2;
const maxPremises = 4;
const footShoulder = 1;
const exactTileLimit = 2 * discoverySide ** 2;
const closed: FrontierStation = Object.freeze({
  y: 0,
  water: false,
  road: false,
  bridge: false,
  excluded: true,
  rock: 0,
  vegetation: 0,
});
const key = (p: Cell) => p.join(":");
const page = ([x, z]: Cell): Cell => [Math.floor(x / frontierSide), Math.floor(z / frontierSide)];
const compare = ([a, b]: Cell, [c, d]: Cell) => a - c || b - d;
const refusal = (
  reason: Extract<SettlementRefusal, { kind: "Refused" }>["reason"],
): SettlementRefusal => ({ kind: "Refused", reason });
const unknown = (
  reason: Extract<SettlementRefusal, { kind: "Unresolved" }>["reason"],
  terrain?: SettlementTerrain,
): SettlementRefusal => ({ kind: "Unresolved", reason, ...(terrain && { terrain }) });

/** Resolve the requested endpoint, not the eligibility of every inheritance
 * link behind it. An inactive endpoint is a proven refusal; an active type
 * may still lack compatible stock or complete physical evidence.
 * @param kit - The independently matched installation for this survey.
 * @param type - One already captured exact role name.
 * @returns A hard refusal only when the type is outside this setting. */
export function inactiveRegionalSettlementRole(kit: RegionKit, type: string) {
  return kit.metadata.hasActiveType(type, { setting: "site:setting" })
    ? undefined
    : ({ kind: "Refused", reason: "UnsupportedRole" } as const);
}

/** Capture just the supported fields before reading a World snapshot or awaiting I/O. */
export function captureSettlementDemand(
  demand: RegionalSettlementDemand,
): RegionalSettlementDemand | undefined {
  const { type, count, floors, style, maxGroundGradePermille } = demand;
  const range = (v: unknown, max: number): v is Cell =>
    Array.isArray(v) &&
    v.length === 2 &&
    v.every(
      (n: unknown) => typeof n === "number" && Number.isSafeInteger(n) && n >= 1 && n <= max,
    ) &&
    (v[0] as number) <= (v[1] as number);
  if (
    typeof type !== "string" ||
    !/^[A-Za-z][\w.-]*:[a-zA-Z][\w.-]*$/u.test(type) ||
    type.length > 128 ||
    !range(count, maxPremises) ||
    (floors !== undefined && !range(floors, 12)) ||
    (style !== undefined &&
      (![style.period, style.richness].every((n) => Number.isFinite(n) && n >= 0 && n <= 1) ||
        !Number.isFinite(style.hue) ||
        style.hue < 0 ||
        style.hue > 360)) ||
    (maxGroundGradePermille !== undefined &&
      (!Number.isSafeInteger(maxGroundGradePermille) ||
        maxGroundGradePermille < 0 ||
        maxGroundGradePermille > 1000))
  )
    return;
  return freezeData({
    type,
    count: [count[0], count[1]] as Cell,
    ...(floors !== undefined && { floors: [floors[0], floors[1]] as Cell }),
    ...(style !== undefined && {
      style: { period: style.period, richness: style.richness, hue: style.hue },
    }),
    ...(maxGroundGradePermille !== undefined && { maxGroundGradePermille }),
  });
}

interface Spine {
  /** Immutable crossing address on the canonical upper side. */ readonly entrance: Cell;
  /** Consecutive stations ordered along the canonical normal. */ readonly stations: readonly Cell[];
  /** Bounded dry gradient cost, used only to order alternatives. */ readonly grade: number;
  readonly bearingM: number;
  readonly earthworkM: number;
}

/** Read only two incident 16x16 regions; no radius around the origin or
 * complete exploration of the broad authored box. Reuse these exact samples
 * for every trial. A protected, unavailable or out-of-box sample stays closed. */
function scout(
  scope: DiscoveryScope,
  source: SiteFrontier,
  demand: RegionalSettlementDemand,
  signal: AbortSignal,
) {
  const { bounds, edge } = scope;
  const width = bounds.end[0] - bounds.min[0],
    height = bounds.end[1] - bounds.min[1];
  if (
    (edge.axis === 0
      ? width !== 2 * discoverySide || height !== discoverySide
      : height !== 2 * discoverySide || width !== discoverySide) ||
    edge.cut !== bounds.min[edge.axis] + discoverySide
  )
    return { kind: "Refused", reason: "Scope" } as const;
  if (scope.maxSamples < exactTileLimit)
    return { kind: "Unresolved", reason: "BudgetExceeded" } as const;
  const samples: FrontierStation[] = [];
  let dry = 0,
    wet = 0,
    protectedStations = 0,
    sampled = 0;
  const n = source.plan.size;
  for (let z = bounds.min[1]; z < bounds.end[1]; z++) {
    signal.throwIfAborted();
    for (let x = bounds.min[0]; x < bounds.end[0]; x++) {
      // A detached experiment cannot retire stock or place an apron inside
      // the retained survey or its one-station construction seam.
      const old = x >= -1 && z >= -1 && x <= n && z <= n;
      if (old || scope.blocked.some((b) => includesDiscoveryCell(b, [x, z]))) {
        ++protectedStations;
        samples.push(closed);
        continue;
      }
      let ground: FrontierStation;
      try {
        ground = source.sample(x, z);
        sampled++;
      } catch {
        signal.throwIfAborted();
        return { kind: "Unresolved", reason: "IncompleteContext", at: [x, z] as Cell } as const;
      }
      // Missing terrain is different from a protected (and still known) place.
      if (!Number.isFinite(ground.y))
        return { kind: "Unresolved", reason: "IncompleteContext", at: [x, z] as Cell } as const;
      if (ground.water && !ground.road && !ground.bridge && !ground.excluded) {
        ++wet;
        samples.push(ground);
      } else if (
        ground.y < -64 ||
        ground.y > 256 ||
        ground.port ||
        ground.excluded ||
        ground.road ||
        ground.bridge
      ) {
        ++protectedStations;
        samples.push(closed);
      } else {
        ++dry;
        samples.push(ground);
      }
    }
  }
  const sample = (x: number, z: number) =>
    includesDiscoveryCell(bounds, [x, z])
      ? (samples[(z - bounds.min[1]) * width + x - bounds.min[0]] ?? closed)
      : closed;
  const open = (p: Cell) => {
    const t = sample(...p);
    return !t.water && !t.excluded;
  };
  const at = (along: number, across: number): Cell =>
    edge.axis === 0 ? [along, across] : [across, along];
  const orth = edge.axis === 0 ? 1 : 0;
  const pitch = source.plan.cellSize;
  const rim = roadSection(pitch).pathHalf;
  const run = Math.max(0, pitch - 2 * rim);
  const rise = Math.min(
    roadRise(pitch, false, false),
    run * ((demand.maxGroundGradePermille ?? 1000) / 1000),
  );
  const spines: Spine[] = [];
  let testedSpines = 0,
    gradeLimitedSpines = 0;
  // One adjacent shoulder must stay clear on each side of the prospective
  // pavement. At the edge the two banks read the same canonical cross section.
  for (
    let lateral = bounds.min[orth] + footShoulder;
    lateral < bounds.end[orth] - footShoulder;
    lateral++
  ) {
    testedSpines++;
    let graded = false;
    const stationOpen = (u: number) =>
      [-footShoulder, 0, footShoulder].every((s) => open(at(u, lateral + s)));
    const join = (u: number, v: number) => {
      if (!stationOpen(u) || !stationOpen(v)) return false;
      const a = sample(...at(u, lateral)).y,
        b = sample(...at(v, lateral)).y;
      if (Math.abs(a - b) <= rise + 1e-8) return true;
      graded = true;
      return false;
    };
    if (join(edge.cut - 1, edge.cut)) {
      let lo = edge.cut - 1,
        hi = edge.cut;
      while (lo > edge.cut - maxBearing && join(lo, lo - 1)) --lo;
      while (hi < edge.cut + maxBearing - 1 && join(hi, hi + 1)) ++hi;
      if (lo <= edge.cut - minBearing && hi >= edge.cut + minBearing - 1) {
        const stations: Cell[] = [];
        let grade = 0,
          min = Infinity,
          max = -Infinity;
        for (let u = lo; u <= hi; u++) {
          const p = at(u, lateral),
            last = stations.at(-1);
          if (last) grade += (sample(...p).y - sample(...last).y) ** 2;
          stations.push(p);
          for (let shoulder = -footShoulder; shoulder <= footShoulder; shoulder++) {
            const h = sample(...at(u, lateral + shoulder)).y;
            min = Math.min(min, h);
            max = Math.max(max, h);
          }
        }
        // The shared lot verifier requires one level road lip along its
        // complete frontage. The midpoint minimizes the worst cut/fill
        // over real dry ground, including the two side shoulders. Refuse a
        // cliff instead of faking a plateau in the retained signed field.
        const earthworkM = (max - min) / 2;
        if (earthworkM <= frontageEarthworkLimit(pitch))
          spines.push({
            entrance: at(edge.cut, lateral),
            stations,
            grade: grade / (stations.length - 1),
            bearingM: min + earthworkM,
            earthworkM,
          });
        else graded = true;
      }
    }
    if (graded) ++gradeLimitedSpines;
  }
  return {
    kind: "Scouted" as const,
    sample,
    spines,
    terrain: {
      stations: samples.length,
      sampled,
      dry,
      wet,
      protected: protectedStations,
      testedSpines,
      gradeLimitedSpines,
    },
  };
}

type Scout = Extract<ReturnType<typeof scout>, { kind: "Scouted" }>;

/** Prepare the ordinary checked lot algorithms on explicitly private scratch.
 * No port is added to the original field, and the prospective path never
 * enters a verified World request, kit authority or worker source memo. */
function frontage(
  scope: DiscoveryScope,
  source: SiteFrontier,
  kit: RegionKit,
  observed: Scout,
  spine: Spine,
  edgeKey: string,
  demand: RegionalSettlementDemand,
) {
  const across = scope.edge.axis === 0 ? 1 : 0;
  const id = `r_${edgeKey.slice(0, 16)}_${String(spine.entrance[across] - scope.bounds.min[across])}`;
  const road = new Set(spine.stations.map(key));
  const port = "preview:" + id;
  const context: RegionContext = {
    kit,
    // This bound is processed only by pure geometry checks. It is not issued
    // by the signed regional author/reader and is never returned to a caller.
    grant: {
      ...scope.bounds,
      catalog: scope.origin.catalog,
      generation: regionalVersion,
      excluded: scope.blocked,
    },
    field: {
      ...source,
      sample(x, z) {
        const t = observed.sample(x, z);
        return road.has(key([x, z]))
          ? { ...t, y: spine.bearingM, road: true, port, rock: 0, vegetation: 0 }
          : t;
      },
    },
  };
  const zone: FrontageZone = {
    ...scope.bounds,
    id,
    type: demand.type,
    count: demand.count,
    ...(demand.floors && { floors: demand.floors }),
    ...(demand.style && { style: demand.style }),
  };
  return { context, zone };
}

/** Count touched logical area and stock output thresholds, independently of
 * solver rankings or any requested page residency. A built-in provider's
 * claimed asset dimensions alone are not a measurement. */
function measureAlternative(
  scope: DiscoveryScope,
  setup: ReturnType<typeof frontage>,
  spine: Spine,
  plots: readonly StreetPlot[],
  signal: AbortSignal,
): SettlementAlternative | undefined {
  const { zone, context } = setup;
  signal.throwIfAborted();
  const touched = regionalSettlementFootprint(scope.edge.axis, { spine: spine.stations, plots });
  if (!touched) return;
  const pages = new Map(
    touched.map((p) => {
      const owner = page(p);
      return [key(owner), owner] as const;
    }),
  );
  if (pages.size > scope.maxPages) return;
  let measuredStockBytes = 0;
  if (
    !verifyDistricts(context, [zone], plots, (bytes) => {
      measuredStockBytes = bytes;
    }) ||
    measuredStockBytes > scope.maxBytes
  )
    return;
  signal.throwIfAborted();
  return {
    id: zone.id,
    entrance: spine.entrance,
    spine: spine.stations,
    bearingM: spine.bearingM,
    earthworkM: spine.earthworkM,
    plots,
    footprintStations: touched.length,
    pages: [...pages.values()].sort(compare),
    measuredStockBytes,
  };
}

/** Return the same bounded occupancy union used by candidate measurement:
 * road/shoulder cells and complete prospective foundation aprons. This is
 * an exact readback shape, not ownership or native world geometry. */
export function regionalSettlementFootprint(
  axis: 0 | 1,
  alternative: Pick<SettlementAlternative, "spine" | "plots">,
): readonly Cell[] | undefined {
  if (
    alternative.spine.length < minBearing * 2 ||
    alternative.spine.length > maxBearing * 2 ||
    !alternative.plots.length ||
    alternative.plots.length > maxPremises
  )
    return;
  const touched = new Map<string, Cell>();
  const add = (p: Cell) => {
    if (!p.every(Number.isSafeInteger)) return false;
    touched.set(key(p), p);
    return touched.size <= exactTileLimit;
  };
  for (const [x, z] of alternative.spine)
    for (let lateral = -footShoulder; lateral <= footShoulder; lateral++)
      if (!add(axis === 0 ? [x, z + lateral] : [x + lateral, z])) return;
  for (const { item } of alternative.plots) {
    if (
      ![item.depth, item.width].every(
        (n) => Number.isSafeInteger(n) && n > 0 && n <= frontierSide - 2 && n % 2 === 1,
      ) ||
      ![0, 1, 2, 3].includes(item.turn) ||
      !visitPad(item, (x, z) => add([x, z]))
    )
      return;
  }
  return [...touched.values()].sort(compare);
}

/** @param scope - Canonical policy and adjacent regions, not a view window.
 * @param source - The original verified empty exterior survey. @param kit - Its actual stock registry.
 * @param demand - Captured abstract usage/count. @param signal - Cancellation fence. */
function prepare(
  scope: DiscoveryScope,
  source: SiteFrontier,
  kit: RegionKit,
  demand: RegionalSettlementDemand,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  if (
    scope.capability !== regionalSettlementCapability ||
    scope.origin.catalog !== kit.metadata.lock ||
    source.growth ||
    source.plan.placed.length ||
    source.plan.feeders ||
    source.plan.avenue ||
    source.plan.tributary
  )
    return refusal("InvalidSource");
  const inactive = inactiveRegionalSettlementRole(kit, demand.type);
  if (inactive) return inactive;
  if (scope.maxPages < 2) return unknown("BudgetExceeded");
  if (!kit.stock.rows.some((row) => suppliesDryFrontage(kit.metadata, demand.type, row)))
    return unknown("UnsupportedRole");
  return scout(scope, source, demand, signal);
}

async function edgeIdentity(scope: DiscoveryScope) {
  return deriveSeedDigest(scope.origin.seed, {
    feature: JSON.stringify([scope.origin.world, scope.origin.frame, scope.origin.catalog]),
    providerVersion: scope.partition,
    purpose: regionalSettlementCapability,
    candidate: JSON.stringify([scope.edge.axis, scope.edge.lower]),
  });
}

async function seal(
  scope: DiscoveryScope,
  source: string,
  demand: RegionalSettlementDemand,
  trial: Omit<Proposal, "digest">,
) {
  // Bind the exact source and scoped probe parameters, including protected
  // stations and outcome metrics, without minting a durable ownership key.
  return canonicalHash({ scope, source, demand, trial });
}

/** Discover new dry access and actual provider-backed plots instead of requiring
 * the director to place each one. Alternatives do not claim new road authority.
 * @param scope - Explicit policy/edge. @param source - Verified retained land.
 * @param kit - Matched local catalog. @param sourceDigest - Exact terrain recipe.
 * @param demand - Abstract use/count and optional tighter requirements.
 * @param signal - Lifetime. @returns A small detached hint for a future regional author. */
export async function trialRegionalSettlement(
  scope: DiscoveryScope,
  source: SiteFrontier,
  kit: RegionKit,
  sourceDigest: string,
  demand: RegionalSettlementDemand,
  signal: AbortSignal,
): Promise<RegionalSettlementTrial> {
  const input = captureSettlementDemand(demand);
  if (!input) return refusal("Scope");
  const observed = prepare(scope, source, kit, input, signal);
  if (observed.kind !== "Scouted") return observed;
  const { terrain } = observed;
  const edgeKey = await edgeIdentity(scope);
  signal.throwIfAborted();
  // Seed only tie-breaks otherwise similar candidates. The same two regions
  // in reverse discovery order neither reseed the spine nor its plot owners.
  const seed = itemKey(key(scope.edge.lower), source.plan.seed ^ scope.edge.axis);
  const score = (s: Spine) => s.grade + 0.05 * noise(itemKey(key(s.entrance), seed));
  const spines = [...observed.spines].sort(
    (a, b) =>
      b.stations.length - a.stations.length ||
      score(a) - score(b) ||
      compare(a.entrance, b.entrance),
  );
  const alternatives: SettlementAlternative[] = [];
  let budgetExceeded = false;
  for (const spine of spines.slice(0, maxCandidates)) {
    signal.throwIfAborted();
    const setup = frontage(scope, source, kit, observed, spine, edgeKey, input);
    const result = planDistricts(setup.context, [setup.zone]);
    if (result.kind !== "Planned") {
      budgetExceeded ||= result.reason === "BudgetExceeded";
      continue;
    }
    const alternative = measureAlternative(scope, setup, spine, result.plots, signal);
    if (!alternative) {
      budgetExceeded = true;
      continue;
    }
    alternatives.push(alternative);
    if (alternatives.length >= maxAlternatives) break;
  }
  if (!alternatives.length)
    return unknown(budgetExceeded ? "BudgetExceeded" : "NoCheckedAlternative", terrain);
  const body = { kind: "Proposed" as const, edgeKey, terrain, alternatives };
  const digest = await seal(scope, sourceDigest, input, body);
  signal.throwIfAborted();
  return freezeData({ ...body, digest });
}

/** Re-run the real original field checks, independently verify the provider's
 * foundation and entrance recipe and reconstruct the footprint/page schedule.
 * Never trust the producer's ranking, cost, candidate label or source digest.
 * @param scope - Current live framed policy. @param source - Restored land.
 * @param kit - Same pinned providers. @param sourceDigest - Live source recipe.
 * @param demand - Original abstract usage. @param proposed - Detached producer bytes.
 * @param signal - Consumer lifetime. @returns Whether this read-only candidate verifies. */
export async function verifyRegionalSettlement(
  scope: DiscoveryScope,
  source: SiteFrontier,
  kit: RegionKit,
  sourceDigest: string,
  demand: RegionalSettlementDemand,
  proposed: unknown,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  try {
    // Hold one data-only observation across asynchronous hashing. Arbitrary
    // properties, cyclic values or a late mutation cannot extend this receipt.
    const limits = {
      ...defaultInputLimits,
      maxBytes: Math.min(scope.maxBytes, 32 * 1024),
      maxNodes: 4096,
    };
    const captured = decodeBoundedJson(canonicalJson(proposed, limits), limits);
    if (
      !captured ||
      typeof captured !== "object" ||
      !("kind" in captured) ||
      captured.kind !== "Proposed"
    )
      return false;
    return await checkProposal(
      scope,
      source,
      kit,
      sourceDigest,
      demand,
      captured as Proposal,
      signal,
    );
  } catch {
    signal.throwIfAborted();
    return false;
  }
}

async function checkProposal(
  scope: DiscoveryScope,
  source: SiteFrontier,
  kit: RegionKit,
  sourceDigest: string,
  demand: RegionalSettlementDemand,
  proposed: Proposal,
  signal: AbortSignal,
) {
  const input = captureSettlementDemand(demand);
  if (
    !input ||
    !Array.isArray(proposed.alternatives) ||
    !proposed.alternatives.length ||
    proposed.alternatives.length > maxAlternatives
  )
    return false;
  const observed = prepare(scope, source, kit, input, signal);
  if (observed.kind !== "Scouted") return false;
  const edgeKey = await edgeIdentity(scope);
  signal.throwIfAborted();
  if (
    proposed.edgeKey !== edgeKey ||
    canonicalJson(proposed.terrain) !== canonicalJson(observed.terrain)
  )
    return false;
  const accepted: SettlementAlternative[] = [];
  const ids = new Set<string>();
  for (const alt of proposed.alternatives as readonly SettlementAlternative[]) {
    signal.throwIfAborted();
    if (
      !Array.isArray(alt.plots) ||
      alt.plots.length < input.count[0] ||
      alt.plots.length > input.count[1] ||
      !Array.isArray(alt.spine) ||
      alt.spine.length > maxBearing * 2 ||
      !Array.isArray(alt.pages) ||
      alt.pages.length > scope.maxPages ||
      ids.has(alt.id)
    )
      return false;
    const spine = observed.spines.find((s) => key(s.entrance) === key(alt.entrance));
    if (!spine) return false;
    const setup = frontage(scope, source, kit, observed, spine, edgeKey, input);
    if (setup.zone.id !== alt.id) return false;
    const measured = measureAlternative(scope, setup, spine, alt.plots, signal);
    if (!measured || canonicalJson(measured) !== canonicalJson(alt)) return false;
    ids.add(alt.id);
    accepted.push(measured);
  }
  const expected: Omit<Proposal, "digest"> = {
    kind: "Proposed",
    edgeKey,
    terrain: observed.terrain,
    alternatives: accepted,
  };
  const digest = await seal(scope, sourceDigest, input, expected);
  signal.throwIfAborted();
  return (
    proposed.digest === digest && canonicalJson(proposed) === canonicalJson({ ...expected, digest })
  );
}
