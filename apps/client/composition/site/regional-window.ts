import { canonicalHash, canonicalJson, freezeData } from "@scenurgy/contracts";
import { siteRoot, type Cell } from "@scenurgy/settlement-pack";
import { centeredSiteClaimChart, planSiteFrontier } from "@scenurgy/settlement-pack/frontier";
import {
  canonicalDiscoveryEdge,
  discoverySide,
  siteDiscoveryPartition,
} from "@scenurgy/settlement-pack/regional-discovery";
import {
  restoreSite,
  selectSiteRegionalContinuation,
  siteFrame,
  type SiteInstallation,
} from "@scenurgy/settlement-pack/specialists";
import type { WorldJournal } from "@scenurgy/world";

const edition = "site:regional-window/v1";
const addressLimit = 2 ** 27;
// Include both SHA strings, authored symbol IDs and dimensions, and two
// signed numeric station observations. Recheck the actual bytes before delivery.
const wireHeaderBytes = 1024;
const wireEdgeBytes = 1536;
export const regionalWindowLimits = freezeData({
  windows: 4,
  cells: 16,
  edges: 64,
  samples: 128,
  bytes: 128 * 1024,
});

/** Half-open window of coarse region indices, not whole-map coverage or a view radius. */
export interface RegionalWindow {
  readonly min: Cell;
  readonly end: Cell;
}
export type RegionalWindowBudget = {
  readonly [K in Exclude<keyof typeof regionalWindowLimits, "windows">]: number;
};

const refused = (
  reason: "Scope" | "BudgetExceeded" | "IncompleteContext" | "NeedsInput" | "Stale",
) => ({ kind: "Refused", reason }) as const;
const neighbours = [
  [-1, 0],
  [0, -1],
  [0, 1],
  [1, 0],
] as const;
const bounded = (n: number, cap: number) => Number.isSafeInteger(n) && n >= 0 && n <= cap;
const address = (value: unknown): value is Cell =>
  Array.isArray(value) &&
  value.length === 2 &&
  value.every(
    (n) => typeof n === "number" && Number.isSafeInteger(n) && Math.abs(n) < addressLimit,
  );
const includes = (outer: RegionalWindow, inner: RegionalWindow) =>
  outer.min[0] <= inner.min[0] &&
  outer.min[1] <= inner.min[1] &&
  inner.end[0] <= outer.end[0] &&
  inner.end[1] <= outer.end[1];

type Edge = NonNullable<ReturnType<typeof canonicalDiscoveryEdge>>;
const order = (a: Edge, b: Edge) =>
  a.lower[0] - b.lower[0] || a.lower[1] - b.lower[1] || a.axis - b.axis;
const key = ({ axis, lower }: Edge) => [axis, ...lower].join(":");

/** Capture before awaiting authenticated source recovery. Charge even duplicate
 * input area so a repeatedly supplied rectangle is not free work. List membership
 * only controls which canonical edges are requested, never what their result is. */
function boundWindows(windows: readonly RegionalWindow[], budget: RegionalWindowBudget) {
  if (!windows.length || windows.length > regionalWindowLimits.windows)
    return refused("BudgetExceeded");
  const { cells, edges, samples, bytes } = budget;
  if (
    !bounded(cells, regionalWindowLimits.cells) ||
    !bounded(edges, regionalWindowLimits.edges) ||
    !bounded(samples, regionalWindowLimits.samples) ||
    !bounded(bytes, regionalWindowLimits.bytes)
  )
    return refused("BudgetExceeded");
  const captured: RegionalWindow[] = [];
  let area = 0;
  for (const window of windows) {
    const { min, end } = window;
    if (!address(min) || !address(end) || min[0] >= end[0] || min[1] >= end[1])
      return refused("Scope");
    area += (end[0] - min[0]) * (end[1] - min[1]);
    if (area > cells) return refused("BudgetExceeded");
    captured.push({ min: [...min], end: [...end] });
  }
  return { kind: "Window" as const, captured, budget: { cells, edges, samples, bytes } };
}

/** A finite union, not its enclosing rectangle. Include each incident edge
 * once even if only one side is in this window, so adjacent consumers publish
 * identical *planning* boundary hints rather than a truncated interior edge. */
function incidentEdges(windows: readonly RegionalWindow[], cap: number) {
  const cells = new Set<string>(),
    edges = new Map<string, Edge>();
  for (const { min, end } of windows)
    for (let z = min[1]; z < end[1]; z++)
      for (let x = min[0]; x < end[0]; x++) {
        const cell = [x, z].join(":");
        if (cells.has(cell)) continue;
        cells.add(cell);
        for (const [dx, dz] of neighbours) {
          const edge = canonicalDiscoveryEdge([
            [x, z],
            [x + dx, z + dz],
          ]);
          if (!edge) return refused("Scope");
          const id = key(edge);
          if (edges.has(id)) continue;
          if (edges.size >= cap) return refused("BudgetExceeded");
          edges.set(id, edge);
        }
      }
  return { kind: "Incident" as const, edges: [...edges.values()].sort(order), cells: cells.size };
}

/** Deliver bounded read-only boundary commitments from one authenticated Site.
 * A dry sample can propose where to measure next. It never proves an available
 * reservation, a continuous grade, an attachment port or a built connector.
 * @param world - Current signed World, including authoring on its original scope.
 * @param kit - Independently chosen installed edition, not a caller's recipe.
 * @param windows - One or more explicit query windows, no painted requirements or camera state.
 * @param budget - Independent limit on every local loop/sample/serialized plan body.
 * @param signal - Attempt lifetime; a cancelled call produces no partial window.
 * @returns Deterministic sparse read plans with no activation or writer side effect. */
export async function planSignedRegionalWindows(
  world: WorldJournal,
  kit: SiteInstallation,
  windows: readonly RegionalWindow[],
  budget: RegionalWindowBudget,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const wanted = boundWindows(windows, budget);
  if (wanted.kind !== "Window") return wanted;
  const incident = incidentEdges(wanted.captured, wanted.budget.edges);
  if (incident.kind !== "Incident") return incident;
  // Reserve each possible field sample and typed wire row before opening
  // the signed source. A SplitScope or out-of-charter edge uses less.
  const reservedSamples = 2 * incident.edges.length;
  const reservedBytes = wireHeaderBytes + wireEdgeBytes * incident.edges.length;
  if (reservedSamples > wanted.budget.samples || reservedBytes > wanted.budget.bytes)
    return refused("BudgetExceeded");
  const { head, view } = world.snapshot();
  const current = () => !signal.aborted && world.head() === head && world.read() === view;
  if (head.catalog !== kit.metadata.lock || head.parent) return refused("IncompleteContext");
  const opened = await restoreSite(world, undefined, kit).catch(() => undefined);
  signal.throwIfAborted();
  if (!current()) return refused("Stale");
  if (!opened) return refused("IncompleteContext");
  const typed = opened.continuationPolicies;
  if (!typed) return refused("NeedsInput");
  const { origin } = typed;
  if (
    origin.world !== head.world ||
    origin.seed !== head.seed ||
    origin.frame !== siteFrame ||
    origin.catalog !== head.catalog
  )
    return refused("IncompleteContext");
  if (wanted.captured.some((window) => !includes(typed.base.policy.regions, window)))
    return refused("Scope");
  const work = incident.edges.map((edge) => ({
    edge,
    scope: selectSiteRegionalContinuation(typed, [edge.lower, edge.upper]),
  }));
  const [site, second] = view.byType(siteRoot, undefined, 2);
  const carrier = site && view.asset(site.id);
  const chart = centeredSiteClaimChart(opened.plan);
  const field = planSiteFrontier(opened.request, opened.plan, kit.stock, kit);
  if (second || !carrier || !chart || field.kind !== "Planned") return refused("IncompleteContext");
  const basis = { ...origin, partition: siteDiscoveryPartition, edition, chart };
  const source = { ...basis, recipe: carrier.recipe.digest };

  let sampleCount = 0;
  const read = (at: Cell) => {
    sampleCount++;
    const s = field.sample(...at);
    const rounded = Math.round(s.y * 1000);
    const yMm = Number.isSafeInteger(rounded) ? rounded || 0 : null;
    return { at, yMm, wet: s.water, retained: !!(s.port || s.excluded || s.road || s.bridge) };
  };
  const hint = async ({ edge, scope }: (typeof work)[number]) => {
    // Neither a visiting window nor a local authored refinement changes the
    // stable address/seed slot. Only the affected decision body may change.
    const id = await canonicalHash({ basis, edge });
    signal.throwIfAborted();
    const where = { id, edge };
    if (scope.kind !== "Selected")
      return { ...where, kind: "OutsideCharter" as const, reason: scope.reason };
    const transverse = edge.axis === 0 ? 1 : 0;
    // Insetting the seeded hint avoids a four-cell corner at this first
    // coarse receiver; another reader of the same edge uses the same slot.
    const across =
      edge.lower[transverse] * discoverySide +
      1 +
      (Number.parseInt(id.slice(0, 4), 16) % (discoverySide - 2));
    const stations = [
      read(edge.axis === 0 ? [edge.cut - 1, across] : [across, edge.cut - 1]),
      read(edge.axis === 0 ? [edge.cut, across] : [across, edge.cut]),
    ] as const;
    const [lower, upper] = stations;
    const gradePermille =
      lower.yMm === null || upper.yMm === null
        ? null
        : Math.ceil((1000 * Math.abs(upper.yMm - lower.yMm)) / chart.pitchMm);
    const limit =
      scope.policy.retaining?.lot.gradePermille ?? scope.policy.demand.maxGroundGradePermille;
    const reason =
      gradePermille === null
        ? "Unknown"
        : stations.some(({ retained }) => retained)
          ? "PreserveTerrain"
          : stations.some(({ wet }) => wet)
            ? "Wet"
            : limit !== undefined && gradePermille > limit
              ? "Grade"
              : undefined;
    const measure = {
      ...where,
      clause: scope.id,
      requirement: scope.policy,
      cutMm: chart.originMm[edge.axis] + edge.cut * chart.pitchMm,
      stations,
      gradePermille,
    };
    // Deferring one seeded slot does not prove that the rest of its edge is blocked.
    if (reason) return { ...measure, kind: "Deferred" as const, reason };
    return { ...measure, kind: "Opportunity" as const, feature: "dry-access-observation" as const };
  };
  const plan: Array<Awaited<ReturnType<typeof hint>> & { readonly digest: string }> = [];
  for (const w of work) {
    const record = await hint(w),
      digest = await canonicalHash(record);
    signal.throwIfAborted();
    if (!current()) return refused("Stale");
    plan.push({ ...record, digest });
  }
  // Digest/charge omits the requested window and order; compare a shared row
  // byte-for-byte even when full neighboring plans have different usage totals.
  const body = { source, plan };
  const bytes = new TextEncoder().encode(canonicalJson(body)).byteLength;
  if (sampleCount > reservedSamples || bytes > reservedBytes) return refused("BudgetExceeded");
  const digest = await canonicalHash(body);
  signal.throwIfAborted();
  if (!current()) return refused("Stale");
  return freezeData({
    kind: "PlanningOnly" as const,
    ...body,
    digest,
    usage: {
      cells: incident.cells,
      edges: plan.length,
      samples: sampleCount,
      bytes,
      reservedSamples,
      reservedBytes,
    },
  });
}
