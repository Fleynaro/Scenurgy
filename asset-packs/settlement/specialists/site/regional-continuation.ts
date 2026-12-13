import {
  ContractFault,
  freezeData,
  planarTicks,
  type Catalog,
  type GenerationIR,
  type Term,
} from "@scenurgy/contracts";
import {
  captureSettlementDemand,
  type RegionalSettlementDemand,
} from "../../site/regions/discovery-settlement";
import {
  canonicalDiscoveryEdge,
  discoverySide,
  includesDiscoveryCell,
  type DiscoveryAnchor,
  type DiscoveryEdgeInput,
} from "../../site/regions/discovery-scope";
import { suppliesDryFrontage } from "../../site/regions/plots";
import { regionalLimitM, type StationBox } from "../../site/regions/contracts";
import { centeredSiteClaimChart } from "../../site/metric-chart";
import type { Cell, SitePlan } from "../../site/model";
import {
  readEmbeddedBearingLimits,
  readRaisedLotLimits,
  type EmbeddedBearingLimits,
  type RaisedLotLimits,
} from "../../transport/embedded-bearing";
import type { SiteInstallation, SiteProviderPack } from "./installation";
import { ensure, ProjectionFault } from "./survey";

export const regionalContinuationOperation = "continuation:region";
export const regionalContinuationRetaining = "continuation:retaining";
export const regionalContinuationOverride = "continuation:override";
export const regionalContinuationReleaseBudget = "continuation:releaseBudget";

const number = { kind: "number" } as const;

/** Only this installed content edition understands the deferred review
 * contract. It does not offer construction or inherit a finite population. */
export const regionalContinuationSitePack: SiteProviderPack = freezeData({
  namespace: "continuation",
  version: "1.0.0",
  recipes: [],
  symbols: [
    {
      id: regionalContinuationOperation,
      kind: "operation",
      label: "Review a regional settlement within the authored whole-region volume",
      signature: {
        args: [{ kind: "geometry" }, { kind: "text" }, number, number, number, number, number],
        result: { kind: "boolean" },
      },
    },
    {
      id: regionalContinuationRetaining,
      kind: "operation",
      label: "Allow independent retaining road and lot dimensions and a walking grade",
      signature: { args: [number, number, number, number, number], result: { kind: "boolean" } },
    },
  ],
});

/** The exact v1 installation cannot acquire a new scoped operation. */
export const scopedRegionalContinuationSitePack: SiteProviderPack = freezeData({
  ...regionalContinuationSitePack,
  version: "2.0.0",
  symbols: [
    ...regionalContinuationSitePack.symbols,
    {
      id: regionalContinuationOverride,
      kind: "operation",
      label: "Tighten the authored regional settlement policy in a disjoint inner volume",
      signature: {
        args: [{ kind: "geometry" }, { kind: "text" }, number, number, number, number, number],
        result: { kind: "boolean" },
      },
    },
  ],
});
/** Explicit lifetime allowance for distinct canonical holds under the saved
 * broad charter. This vocabulary alone installs no claim or writer. */
export const budgetedRegionalContinuationSitePack: SiteProviderPack = freezeData({
  ...scopedRegionalContinuationSitePack,
  version: "3.0.0",
  symbols: [
    ...scopedRegionalContinuationSitePack.symbols,
    {
      id: regionalContinuationReleaseBudget,
      kind: "operation",
      label: "Limit the total number of reserved edges in this regional charter",
      signature: { args: [number], result: { kind: "boolean" } },
    },
  ],
});
const overrideLimit = 4;
/** Dedicated bounded prototype, under the original 16-receipt retention envelope. */
const releaseBudgetLimit = 4;

function continuationEdition(catalog: Catalog) {
  const pin = catalog.packPin(regionalContinuationSitePack.namespace);
  if (pin?.version.startsWith(regionalContinuationSitePack.version + "-")) return "single";
  if (pin?.version.startsWith(scopedRegionalContinuationSitePack.version + "-")) return "scoped";
  if (pin?.version.startsWith(budgetedRegionalContinuationSitePack.version + "-"))
    return "budgeted";
  return undefined;
}

/** @param catalog - Independently linked edition, not a request-supplied pack ID.
 * @returns Whether it supports and requires an authenticated continuation source. */
export function supportsRegionalContinuation(catalog: Catalog) {
  return continuationEdition(catalog) !== undefined;
}

/** @param op - A direct logical operation. @returns Whether it defines future scope, not initial layout. */
export const regionalContinuationClause = (op: string) =>
  op === regionalContinuationOperation ||
  op === regionalContinuationRetaining ||
  op === regionalContinuationOverride ||
  op === regionalContinuationReleaseBudget;

/** @param term - Bounded normalized expression; calls can occur beneath boolean or quantified terms.
 * @returns Whether it contains a permission-bearing constraint. */
function includesClause(term: Term | undefined): boolean {
  if (term?.kind === "call")
    return regionalContinuationClause(term.op) || term.args.some(includesClause);
  return term?.kind === "quantifier" && includesClause(term.predicate);
}

/** @param term - Normalized numeric literal. @returns Exact integer, no dynamic reduction. */
function integer(term: Term | undefined) {
  ensure(
    term?.kind === "literal" && typeof term.value === "number" && Number.isSafeInteger(term.value),
  );
  return term.value;
}

/** @param ir - Original typed Director source.
 * @param kit - Exact active stock and registry that can supply the abstract output role.
 * @param plan - Original signed scale, not a worker or camera origin.
 * @returns Immutable regional policy material, or no directive. A malformed
 * directive fails the whole original request, including cold reconstruction. */
export function projectRegionalContinuation(
  ir: GenerationIR,
  kit: Pick<SiteInstallation, "metadata" | "stock">,
  plan: Pick<SitePlan, "size" | "cellSize">,
): SiteRegionalContinuation | SiteRegionalContinuationPolicies | undefined {
  const edition = continuationEdition(kit.metadata);
  if (!edition) return;
  const direct = ir.constraints.filter(({ expression }) => includesClause(expression));
  // A logical implication, soft preference or dynamically inherited rule
  // can never enlarge the Director's granted region. This edition only
  // accepts explicit root clauses that survive exact typed replay.
  ensure(
    ir.rules.every(
      ({ derive, guard }) =>
        !includesClause(guard) && derive.every(({ expression }) => !includesClause(expression)),
    ) &&
      ir.overrides.every(({ replacement }) => !includesClause(replacement.expression)) &&
      direct.every(
        ({ strength, inherited, expression }) =>
          strength === "hard" &&
          !inherited &&
          expression.kind === "call" &&
          regionalContinuationClause(expression.op),
      ),
  );
  const regions = direct.filter(
    ({ expression }) =>
      expression.kind === "call" && expression.op === regionalContinuationOperation,
  );
  const profiles = direct.filter(
    ({ expression }) =>
      expression.kind === "call" && expression.op === regionalContinuationRetaining,
  );
  if (!direct.length) return;
  ensure(regions.length === 1 && profiles.length <= 1);
  const budgets = direct.filter(
    ({ expression }) =>
      expression.kind === "call" && expression.op === regionalContinuationReleaseBudget,
  );
  ensure(budgets.length <= (edition === "budgeted" ? 1 : 0));
  const budget = budgets[0];
  let releaseBudget: SiteRegionalReleaseBudget | undefined;
  if (budget) {
    ensure(budget.expression.kind === "call" && profiles.length === 1);
    const maxEdges = integer(budget.expression.args[0]);
    ensure(maxEdges >= 1 && maxEdges <= releaseBudgetLimit, "RejectedAssignment");
    releaseBudget = { id: budget.id, maxEdges };
  }
  const root = regions[0];
  ensure(root);
  const children = direct.filter(
    ({ expression }) =>
      expression.kind === "call" && expression.op === regionalContinuationOverride,
  );
  ensure(children.length <= (edition === "single" ? 0 : overrideLimit));
  const chart = centeredSiteClaimChart(plan);
  ensure(chart);
  const base = readRegion(root.expression, ir, kit, chart, profiles[0]?.expression);
  if (edition === "single") return base;
  const overrides: SiteRegionalWindow[] = [];
  for (const child of children) {
    const narrowed = readRegion(child.expression, ir, kit, chart, profiles[0]?.expression);
    const { regions, demand, pavementWidthMm } = narrowed;
    ensure(
      encloses(base.regions, regions) &&
        !encloses(regions, base.regions) &&
        overrides.every(({ policy }) => !overlap(policy.regions, regions)) &&
        pavementWidthMm === base.pavementWidthMm &&
        kit.metadata.isSubtype(demand.type, base.demand.type) &&
        narrows(base.demand.count, demand.count) &&
        demand.floors &&
        base.demand.floors &&
        narrows(base.demand.floors, demand.floors),
      "RejectedAssignment",
    );
    overrides.push({ id: child.id, policy: narrowed });
  }
  return freezeData({
    kind: "ScopedRegionalContinuation" as const,
    origin: { world: ir.world, frame: ir.scope.frame, catalog: ir.catalog, seed: ir.effectiveSeed },
    base: { id: root.id, policy: base },
    overrides,
    ...(releaseBudget && { releaseBudget }),
  });
}

const encloses = (outer: StationBox, inner: StationBox) =>
  outer.min[0] <= inner.min[0] &&
  outer.min[1] <= inner.min[1] &&
  outer.end[0] >= inner.end[0] &&
  outer.end[1] >= inner.end[1];
const overlap = (a: StationBox, b: StationBox) =>
  a.min[0] < b.end[0] && b.min[0] < a.end[0] && a.min[1] < b.end[1] && b.min[1] < a.end[1];
const narrows = (broad: Cell, exact: Cell) => broad[0] <= exact[0] && broad[1] >= exact[1];

/** The broad profile is fixed; each window passes the same typed, metric and provider checks. */
function readRegion(
  declared: Term,
  ir: GenerationIR,
  { metadata: catalog, stock }: Pick<SiteInstallation, "metadata" | "stock">,
  chart: NonNullable<ReturnType<typeof centeredSiteClaimChart>>,
  retaining?: Term,
): SiteRegionalContinuation {
  ensure(declared.kind === "call");
  const [shape, role, lo, hi, minFloors, maxFloors, width] = declared.args;
  ensure(shape?.kind === "shape" && role?.kind === "literal" && typeof role.value === "string");
  const outline = ir.shapes[shape.shape];
  // Future policy is a separate explicitly authored envelope. It never
  // widens the square footprint of the present World.Generate write grant.
  ensure(outline?.kind === "volume" && outline.min[1] === -64 && outline.max[1] === 256);
  const coarsePitch = discoverySide * chart.pitchMm;
  const axes = [outline.min[0], outline.min[2], outline.max[0], outline.max[2]];
  ensure(
    axes.every((v) => Math.abs(v) <= regionalLimitM),
    "RejectedAssignment",
  );
  let mm: ReturnType<typeof planarTicks>;
  try {
    mm = planarTicks(
      { min: [outline.min[0], outline.min[2]], max: [outline.max[0], outline.max[2]] },
      "/continuation/regions",
    );
  } catch (error) {
    if (error instanceof ContractFault) throw new ProjectionFault("RejectedAssignment");
    throw error;
  }
  const box: StationBox = {
    min: [(mm.x0 - chart.originMm[0]) / coarsePitch, (mm.z0 - chart.originMm[1]) / coarsePitch],
    end: [(mm.x1 - chart.originMm[0]) / coarsePitch, (mm.z1 - chart.originMm[1]) / coarsePitch],
  };
  ensure([...box.min, ...box.end].every(Number.isSafeInteger), "RejectedAssignment");
  const area = (box.end[0] - box.min[0]) * (box.end[1] - box.min[1]);
  ensure(area >= 2 && area <= 4096, "RejectedAssignment");
  let type: string;
  try {
    type = catalog.resolve(role.value, "type", ir.context, "/continuation/type").id;
  } catch (error) {
    if (error instanceof ContractFault) throw new ProjectionFault("Unsupported");
    throw error;
  }
  // Do not reinterpret roadway, props or a generic installed symbol as
  // buildings. Compatible independent dry frontage providers may supply a role.
  ensure(stock.rows.some((row) => suppliesDryFrontage(catalog, type, row)));
  const demand = captureSettlementDemand({
    type,
    count: [integer(lo), integer(hi)],
    floors: [integer(minFloors), integer(maxFloors)],
  });
  const pavementWidthMm = integer(width);
  ensure(
    demand && pavementWidthMm >= 2000 && pavementWidthMm <= 4000 && pavementWidthMm % 250 === 0,
    "RejectedAssignment",
  );
  if (!retaining) return freezeData({ regions: box, demand, pavementWidthMm });
  ensure(retaining.kind === "call");
  const [roadExposed, roadBuried, lotExposed, lotBuried, grade] = retaining.args;
  const road = readEmbeddedBearingLimits({
    maxExposedMm: integer(roadExposed),
    maxBuriedMm: integer(roadBuried),
  });
  const lot = readRaisedLotLimits({
    maxExposedMm: integer(lotExposed),
    maxBuriedMm: integer(lotBuried),
    gradePermille: integer(grade),
  });
  ensure(road && lot, "RejectedAssignment");
  return freezeData({ regions: box, demand, pavementWidthMm, retaining: { road, lot } });
}

/** Exact future-planning authority obtained from an authenticated original source. */
export interface SiteRegionalContinuation {
  /** Half-open signed region addresses in the original survey's chart. */
  readonly regions: StationBox;
  /** Independently selectable dry-frontage role and bounded rough-zone inventory. */
  readonly demand: RegionalSettlementDemand;
  /** Required native road width, in integer mm. */
  readonly pavementWidthMm: number;
  /** Exact authored ceilings; omitted means the existing level-bearing check only. */
  readonly retaining?: { readonly road: EmbeddedBearingLimits; readonly lot: RaisedLotLimits };
}

/** One exact authored constraint and the independent interpretation of its window. */
export interface SiteRegionalWindow {
  readonly id: string;
  readonly policy: SiteRegionalContinuation;
}

/** Exact total author-supplied upper limit, not renewed by a local override,
 * an unbuilt reservation, a new worker, a different neighbor or a camera. */
export interface SiteRegionalReleaseBudget {
  readonly id: string;
  readonly maxEdges: number;
}

/** Scoped policies preserve the broad demand separately, even when covered by refinements. */
export interface SiteRegionalContinuationPolicies {
  readonly kind: "ScopedRegionalContinuation";
  readonly origin: DiscoveryAnchor;
  readonly base: SiteRegionalWindow;
  readonly overrides: readonly SiteRegionalWindow[];
  /** Absent when the original admitted charter has no durable release allowance. */
  readonly releaseBudget?: SiteRegionalReleaseBudget;
}

/** @param source - Policies reopened from the original typed World ticket.
 * @param input - Adjacent coarse cells, in either order.
 * @returns A bounded read policy, never an allowance, reservation or writer.
 * Refuse mixed edges rather than silently losing a local override. */
export function selectSiteRegionalContinuation(
  source: SiteRegionalContinuationPolicies,
  input: DiscoveryEdgeInput,
) {
  const adjacent = canonicalDiscoveryEdge(input);
  if (!adjacent) return { kind: "Refused", reason: "Scope" } as const;
  const { lower, upper } = adjacent;
  const { base, overrides, origin } = source;
  if (
    !includesDiscoveryCell(base.policy.regions, lower) ||
    !includesDiscoveryCell(base.policy.regions, upper)
  )
    return { kind: "Refused", reason: "Scope" } as const;
  const at = (cell: Cell) =>
    overrides.find(({ policy }) => includesDiscoveryCell(policy.regions, cell)) ?? base;
  const selected = at(lower);
  if (selected !== at(upper)) return { kind: "Refused", reason: "SplitScope" } as const;
  const edge: DiscoveryEdgeInput = [lower, upper];
  return freezeData({ kind: "Selected" as const, origin, edge, ...selected });
}

/** @param chart - Canonical centred Site chart, immutable under renderer rebases.
 * @param point - Camera eye in logical metres, not Float32-relative presentation coordinates.
 * @returns A single coarse address or none outside the portable signed partition. */
export function regionAtSiteCamera(
  chart: NonNullable<ReturnType<typeof centeredSiteClaimChart>>,
  point: readonly [number, number, number],
): Cell | undefined {
  const pitch = discoverySide * chart.pitchMm;
  const one = (coordinate: number, i: 0 | 1) =>
    Number.isFinite(coordinate) && Math.abs(coordinate) <= regionalLimitM
      ? Math.floor((coordinate * 1000 - chart.originMm[i]) / pitch) || 0
      : undefined;
  const x = one(point[0], 0),
    z = one(point[2], 1);
  return x !== undefined && z !== undefined ? [x, z] : undefined;
}
