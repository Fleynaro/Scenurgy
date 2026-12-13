import { canonicalJson, freezeData, type DurableId } from "@scenurgy/contracts";
import type { WorldJournal } from "@scenurgy/world";
import type { Cell } from "@scenurgy/settlement-pack";
import { planSiteFrontier, type SiteFrontier } from "@scenurgy/settlement-pack/frontier";
import { opposedSiteStubs } from "@scenurgy/settlement-pack/transport/literal-world";
import { measurePavementEnd } from "@scenurgy/settlement-pack/transport/pavement-end";
import { readIndexedRoadSite, type IndexedRoadTraffic } from "../grade-replay";
import { nominateSitePavementEnd } from "../pavement-ends";
import { urbanRoutePrefix } from "../urban-overpass";
import { urbanThroughCatalog } from "../../site/urban-overpass.edition";
import { readThroughReceipt, urbanThroughDraft, type UrbanThroughDemand } from "./contract";
import { reviewUrbanThrough, urbanThroughSite } from "./index";

/** Intent before review, never journal authority. An existing exact
 * UrbanThroughDemand is also a legal, fully pinned envelope. */
export type UrbanThroughEnvelope = Omit<UrbanThroughDemand, "station" | "lowerAxis" | "spanMm"> & {
  /** Omission searches actual occupied public outlets. Never a nearest-station snap. */
  readonly station?: Cell;
  readonly lowerAxis?: 0 | 1;
  /** Exact or inclusive engineering interval, in millimetres. Only the
   * existing 8–24 m bridge stock in 2 m increments can be nominated. */
  readonly spanMm?: number | readonly [number, number];
};

const maxPairs = 8,
  maxReviews = 9;
const fields = new Set([
  "station",
  "lowerAxis",
  "spanMm",
  "lowerWidthMm",
  "lowerHeadroomMm",
  "lowerReachMm",
  "upperWidthMm",
  "upperHeadroomMm",
  "riseMm",
  "slabMm",
  "gradePermille",
]);

/** Snapshot the bounded values before yielding to the catalog reader.
 * In particular an explicit null, invalid tuple or extra author field
 * cannot silently turn a hard pin into unconstrained search. */
function envelope(raw: unknown) {
  if (
    !raw ||
    typeof raw !== "object" ||
    Array.isArray(raw) ||
    Object.keys(raw).some((key) => !fields.has(key))
  )
    return;
  const span = "spanMm" in raw ? raw.spanMm : [8000, 24000];
  const limits = typeof span === "number" ? [span, span] : span;
  if (!Array.isArray(limits) || limits.length !== 2) return;
  const [min, max] = limits as unknown[];
  if (
    typeof min !== "number" ||
    typeof max !== "number" ||
    !Number.isSafeInteger(min) ||
    !Number.isSafeInteger(max) ||
    min < 8000 ||
    min > max ||
    max > 24000
  )
    return;
  const first = Math.ceil(min / 2000) * 2000;
  if (first > max) return;
  // Reuse the exact receiver's scalar domain. The validation coordinates
  // below are discarded: a ticket is only ever made for a measured pair.
  const parsed = readThroughReceipt({
    ...raw,
    station: "station" in raw ? raw.station : [1, 1],
    lowerAxis: "lowerAxis" in raw ? raw.lowerAxis : 0,
    spanMm: first,
  });
  if (!parsed) return;
  const { station, lowerAxis, spanMm, ...dimensions } = parsed;
  return freezeData({
    station: "station" in raw ? station : undefined,
    lowerAxis: "lowerAxis" in raw ? lowerAxis : undefined,
    dimensions,
    first: spanMm,
    max,
  });
}

type Scope = NonNullable<ReturnType<typeof envelope>>;
interface Pair {
  readonly station: Cell;
  readonly lowerAxis: 0 | 1;
  readonly ends: readonly [Cell, Cell];
}

function candidates(field: SiteFrontier, scope: Scope, signal: AbortSignal) {
  const { plan } = field;
  const inhabited = new Set(plan.districts?.map((row) => row.port));
  const outlets = new Set(
    plan.blockStreets?.filter((row) => inhabited.has(row.port)).map((row) => row.port),
  );
  const seen = new Set<number>();
  const pairs: Pair[] = [];
  // The port, not the first or longest user stroke, tells us which
  // direction to follow. A dry straight public run can end at the first
  // interruption; it cannot resume through a gap or an unrelated block.
  for (const port of field.ports) {
    signal.throwIfAborted();
    if (port.kind !== "road" || !outlets.has(port.id)) continue;
    const axis = port.out[0] === 0 ? 1 : 0;
    if (scope.lowerAxis !== undefined && axis !== scope.lowerAxis) continue;
    const [dx, dz] = port.out;
    for (let n = 1; n < plan.size - 1; n++) {
      const x = port.at[0] - n * dx,
        z = port.at[1] - n * dz;
      if (x < 1 || z < 1 || x >= plan.size - 1 || z >= plan.size - 1) break;
      const index = z * plan.size + x,
        cell = plan.tiles[index];
      if (!cell?.road || cell.water || cell.excluded || cell.bridge || cell.y !== port.y) break;
      if (scope.station && (x !== scope.station[0] || z !== scope.station[1])) continue;
      const key = index * 2 + axis;
      if (seen.has(key)) continue;
      seen.add(key);
      const station: Cell = [x, z];
      const ends = opposedSiteStubs(plan, station, axis);
      if (!ends) continue;
      // Do not silently take the first N ports in metadata order.
      if (pairs.length === maxPairs) return;
      pairs.push({ station, lowerAxis: axis, ends });
    }
  }
  return pairs;
}

interface Option {
  readonly demand: UrbanThroughDemand;
  readonly ends: Pair["ends"];
  readonly grades: readonly [number, number];
  readonly worst: number;
}

// A cheap estimated slope from the tile centre would not account for
// the *actual* old rim, which normally ends part-way across a cell.
function rank(
  source: IndexedRoadTraffic,
  pair: Pair,
  scope: Scope,
  options: Option[],
  signal: AbortSignal,
) {
  const { station, lowerAxis, ends } = pair;
  const { plan, sheets } = source;
  const { upperWidthMm, upperHeadroomMm, gradePermille, riseMm } = scope.dimensions;
  const axis = lowerAxis === 0 ? 2 : 0;
  const measure = (at: Cell, direction: 1 | -1) => {
    const end = nominateSitePavementEnd(plan, at, upperWidthMm, upperHeadroomMm, gradePermille);
    if (!end || end.profile.axis !== axis || end.profile.outward !== direction) return;
    const proof = measurePavementEnd(end.profile, sheets.path, sheets.ground, signal);
    if (proof.kind === "Measured") return end.profile;
    if (proof.reason === "BudgetExceeded") return "BudgetExceeded";
    return;
  };
  const first = measure(ends[0], 1);
  if (first === "BudgetExceeded") return first;
  if (!first) return;
  const last = measure(ends[1], -1);
  if (last === "BudgetExceeded") return last;
  const y = plan.tiles[station[1] * plan.size + station[0]]?.y;
  if (!last || y === undefined || first.bedM !== y || last.bedM !== y) return;
  const mid = (station[lowerAxis === 0 ? 1 : 0] + 0.5 - plan.size / 2) * plan.cellSize;
  const top = y + riseMm / 1000;
  for (let spanMm = scope.first; spanMm <= scope.max; spanMm += 2000) {
    const a = mid - spanMm / 2000 - first.rimM[axis],
      b = last.rimM[axis] - mid - spanMm / 2000;
    if (a <= 0 || b <= 0) break;
    // A score is not an acceptance test. The receiver uses the exact
    // planar contact proof, checks both independent grades and measures
    // the actual native slab, soffit, bearings, occupants and lower arm.
    const grades = [(1000 * (top - first.rimM[1])) / a, (1000 * (top - last.rimM[1])) / b] as const;
    options.push({
      demand: { ...scope.dimensions, station, lowerAxis, spanMm },
      ends,
      grades,
      worst: Math.max(...grades),
    });
  }
  return;
}

type Rejection = "Envelope" | "Source" | "Stale" | "BudgetExceeded" | "NoVerifiedMatch";
const refused = (reason: Rejection, reviews = 0) =>
  ({ kind: "Rejected", reason, reviews }) as const;

/** @param journal - Authenticated first occupied survey.
 * @param commandId - Proposed exact command, never consumed during discovery.
 * @param input - Fixed section and optional engineering or location constraints.
 * @param signal - One cancellation scope across all offers.
 * @param allowance - Total permitted exact reviews, never per arm or pair.
 * @returns The existing reviewed command and the measured reason for its
 * selection. It still needs explicit submission through the normal host.
 * No search state enters the journal. A cold reader gets the exact choice,
 * not permission to choose again. */
export async function reviewThroughEnvelope(
  journal: WorldJournal,
  commandId: DurableId,
  input: UrbanThroughEnvelope,
  signal: AbortSignal,
  allowance = maxReviews,
) {
  signal.throwIfAborted();
  const scope = envelope(input);
  if (!scope || !Number.isSafeInteger(allowance) || allowance < 1 || allowance > maxReviews)
    return refused("Envelope");
  const before = journal.snapshot();
  if (
    before.head.parent ||
    before.head.catalog !== urbanThroughCatalog ||
    before.head.revision !== 1
  )
    return refused("Source");
  const prefix = urbanRoutePrefix(journal, before, []);
  if (!prefix) return refused("Source");
  const current = () =>
    journal.head() === before.head && journal.read() === before.view && !signal.aborted;
  const kit = await urbanThroughSite();
  signal.throwIfAborted();
  if (!current()) return refused("Stale");
  const source = await readIndexedRoadSite(prefix.source, kit, current, signal, true);
  signal.throwIfAborted();
  if (!current()) return refused("Stale");
  if (!source?.district) return refused("Source");
  const field = planSiteFrontier(source.district.request, source.plan, kit.stock, kit);
  if (field.kind !== "Planned") return refused("Source");
  const pairs = candidates(field, scope, signal);
  if (!pairs) return refused("BudgetExceeded");
  const options: Option[] = [];
  for (const pair of pairs) {
    if (rank(source, pair, scope, options, signal) === "BudgetExceeded")
      return refused("BudgetExceeded");
  }
  options.sort(
    (a, b) =>
      a.worst - b.worst ||
      a.demand.spanMm - b.demand.spanMm ||
      a.demand.lowerAxis - b.demand.lowerAxis ||
      a.demand.station[0] - b.demand.station[0] ||
      a.demand.station[1] - b.demand.station[1],
  );
  let reviews = 0;
  for (const option of options) {
    signal.throwIfAborted();
    if (!current()) return refused("Stale", reviews);
    if (reviews === allowance) return refused("BudgetExceeded", reviews);
    reviews++;
    const command = canonicalJson(urbanThroughDraft(before.head, commandId, option.demand));
    const review = await reviewUrbanThrough(journal, command, signal);
    signal.throwIfAborted();
    if (!current()) return refused("Stale", reviews);
    if (review)
      return {
        kind: "Reviewed",
        selection: freezeData(option),
        reviews,
        nominatedPairs: pairs.length,
        review,
      } as const;
  }
  return refused("NoVerifiedMatch", reviews);
}
