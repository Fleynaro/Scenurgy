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
import { discoverySide } from "../../site/regions/discovery-scope";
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

/** @param catalog - Independently linked edition, not a request-supplied pack ID.
 * @returns Whether it supports and requires an authenticated continuation source. */
export function supportsRegionalContinuation(catalog: Catalog) {
  const pin = catalog.packPin(regionalContinuationSitePack.namespace);
  return pin?.version.startsWith(regionalContinuationSitePack.version + "-") === true;
}

/** @param op - A direct logical operation. @returns Whether it defines future scope, not initial layout. */
export const regionalContinuationClause = (op: string) =>
  op === regionalContinuationOperation || op === regionalContinuationRetaining;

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
): SiteRegionalContinuation | undefined {
  const { metadata: catalog, stock } = kit;
  if (!supportsRegionalContinuation(catalog)) return;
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
  const declared = regions[0]?.expression;
  ensure(declared?.kind === "call");
  const [shape, role, lo, hi, minFloors, maxFloors, width] = declared.args;
  ensure(shape?.kind === "shape" && role?.kind === "literal" && typeof role.value === "string");
  const outline = ir.shapes[shape.shape];
  // Future policy is a separate explicitly authored envelope. It never
  // widens the square footprint of the present World.Generate write grant.
  ensure(outline?.kind === "volume" && outline.min[1] === -64 && outline.max[1] === 256);
  const chart = centeredSiteClaimChart(plan);
  ensure(chart);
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
  const retaining = profiles[0]?.expression;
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
