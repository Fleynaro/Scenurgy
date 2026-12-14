import { canonicalHash, canonicalJson, freezeData } from "@scenurgy/contracts";
import type { Cell } from "@scenurgy/settlement-pack";
import { centeredSiteClaimChart, type SiteFrontier } from "@scenurgy/settlement-pack/frontier";
import {
  canonicalDiscoveryEdge,
  discoverySide,
  siteDiscoveryPartition,
} from "@scenurgy/settlement-pack/regional-discovery";
import {
  selectSiteRegionalContinuation,
  type SiteRegionalContinuationPolicies,
} from "@scenurgy/settlement-pack/specialists";
import { record, regionalWindowProfile as edition } from "./wire";
import { readRegionalReconnaissance, reconnaissanceEdgeCharge } from "./regional-reconnaissance";
import { connectionCharge, regionalConnectionLimits } from "./regional-reconnaissance-graph";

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

/** Distinct optional observation allowance. Neither the old windows nor
 * the 3 MiB portable transport reservation are enlarged. */
export const regionalConnectedWindowLimits = freezeData({
  ...regionalWindowLimits,
  cells: regionalConnectionLimits.cells,
  edges: regionalConnectionLimits.edges,
  samples:
    connectionCharge(regionalConnectionLimits.cells, 2).samples +
    regionalConnectionLimits.edges * 16,
});

/** Half-open window of coarse region indices, not whole-map coverage or a view radius. */
export interface RegionalWindow {
  readonly min: Cell;
  readonly end: Cell;
}
export type RegionalWindowBudget = {
  readonly [K in Exclude<keyof typeof regionalWindowLimits, "windows">]: number;
};

export const windowRefusal = (
  reason: "Scope" | "BudgetExceeded" | "IncompleteContext" | "NeedsInput" | "Stale",
) => ({ kind: "Refused", reason }) as const;
const neighbours = [
  [-1, 0],
  [0, -1],
  [0, 1],
  [1, 0],
] as const;
const bounded = (n: unknown, cap: number): n is number =>
  typeof n === "number" && Number.isSafeInteger(n) && n >= 0 && n <= cap;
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
function boundWindows(windows: readonly unknown[], budget: unknown, connected: boolean) {
  const caps = connected ? regionalConnectedWindowLimits : regionalWindowLimits;
  if (!record(budget)) return windowRefusal("Scope");
  if (!windows.length || windows.length > caps.windows) return windowRefusal("BudgetExceeded");
  const { cells, edges, samples, bytes } = budget;
  if (
    !bounded(cells, caps.cells) ||
    !bounded(edges, caps.edges) ||
    !bounded(samples, caps.samples) ||
    !bounded(bytes, caps.bytes)
  )
    return windowRefusal("BudgetExceeded");
  const captured: RegionalWindow[] = [];
  let area = 0;
  for (const window of windows) {
    if (!record(window)) return windowRefusal("Scope");
    const { min, end } = window;
    if (!address(min) || !address(end) || min[0] >= end[0] || min[1] >= end[1])
      return windowRefusal("Scope");
    area += (end[0] - min[0]) * (end[1] - min[1]);
    if (area > cells) return windowRefusal("BudgetExceeded");
    captured.push({ min: [...min], end: [...end] });
  }
  return { kind: "Window" as const, captured, budget: { cells, edges, samples, bytes } };
}

/** A finite union, not its enclosing rectangle. Include each incident edge
 * once even if only one side is in this window, so adjacent consumers publish
 * identical *planning* boundary hints rather than a truncated interior edge. */
function incidentEdges(windows: readonly RegionalWindow[], cap: number) {
  const cells = new Map<string, Cell>(),
    edges = new Map<string, Edge>();
  for (const { min, end } of windows)
    for (let z = min[1]; z < end[1]; z++)
      for (let x = min[0]; x < end[0]; x++) {
        const cell = [x, z].join(":");
        if (cells.has(cell)) continue;
        cells.set(cell, [x, z]);
        for (const [dx, dz] of neighbours) {
          const edge = canonicalDiscoveryEdge([
            [x, z],
            [x + dx, z + dz],
          ]);
          if (!edge) return windowRefusal("Scope");
          const id = key(edge);
          if (edges.has(id)) continue;
          if (edges.size >= cap) return windowRefusal("BudgetExceeded");
          edges.set(id, edge);
        }
      }
  return {
    kind: "Incident" as const,
    edges: [...edges.values()].sort(order),
    cells: cells.size,
    addresses: [...cells.values()].sort((a, b) => a[0] - b[0] || a[1] - b[1]),
  };
}

/** Validate both host and Worker local resource admission before touching terrain. */
export function captureRegionalWindows(
  windows: readonly unknown[],
  budget: unknown,
  probe?: unknown,
) {
  const reconnaissance = probe === undefined ? undefined : readRegionalReconnaissance(probe);
  if (probe !== undefined && !reconnaissance) return windowRefusal("Scope");
  const connection = reconnaissance?.connection;
  const wanted = boundWindows(windows, budget, !!connection);
  if (wanted.kind !== "Window") return wanted;
  const incident = incidentEdges(wanted.captured, wanted.budget.edges);
  if (incident.kind !== "Incident") return incident;
  // Reserve each possible field sample and typed wire row before opening
  // the signed source. A SplitScope or out-of-charter edge uses less.
  const perEdge = reconnaissance
    ? reconnaissanceEdgeCharge(reconnaissance)
    : { samples: 2, bytes: wireEdgeBytes };
  if (
    connection &&
    connection.ends.some(
      (point) => !incident.addresses.some((p) => p[0] === point[0] && p[1] === point[1]),
    )
  )
    return windowRefusal("Scope");
  const route = connection ? connectionCharge(incident.cells, connection.alternatives) : undefined;
  const reservedSamples = perEdge.samples * incident.edges.length + (route?.samples ?? 0);
  const reservedBytes =
    wireHeaderBytes + perEdge.bytes * incident.edges.length + (route?.bytes ?? 0);
  if (reservedSamples > wanted.budget.samples || reservedBytes > wanted.budget.bytes)
    return windowRefusal("BudgetExceeded");
  return freezeData({
    kind: "Captured" as const,
    captured: wanted.captured,
    budget: wanted.budget,
    incident,
    reservedSamples,
    reservedBytes,
    ...(reconnaissance && { reconnaissance }),
  });
}

export type CapturedRegionalWindows = Extract<
  ReturnType<typeof captureRegionalWindows>,
  { kind: "Captured" }
>;

/** Pure bounded evaluator for an independently authenticated original signed field. */
export async function planRegionalWindowField(
  typed: SiteRegionalContinuationPolicies,
  field: SiteFrontier,
  recipe: string,
  wanted: CapturedRegionalWindows,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const { origin } = typed;
  const { reservedSamples, reservedBytes } = wanted;
  const chart = centeredSiteClaimChart(field.plan);
  if (!chart) return windowRefusal("IncompleteContext");
  if (wanted.captured.some((window) => !includes(typed.base.policy.regions, window)))
    return windowRefusal("Scope");
  const work = wanted.incident.edges.map((edge) => ({
    edge,
    scope: selectSiteRegionalContinuation(typed, [edge.lower, edge.upper]),
  }));
  const basis = { ...origin, partition: siteDiscoveryPartition, edition, chart };
  const source = { ...basis, recipe };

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
    plan.push({ ...record, digest });
  }
  // Digest/charge omits the requested window and order; compare a shared row
  // byte-for-byte even when full neighboring plans have different usage totals.
  const body = { source, plan };
  const bytes = new TextEncoder().encode(canonicalJson(body)).byteLength;
  if (sampleCount > reservedSamples || bytes > reservedBytes)
    return windowRefusal("BudgetExceeded");
  const digest = await canonicalHash(body);
  signal.throwIfAborted();
  return freezeData({
    kind: "PlanningOnly" as const,
    ...body,
    digest,
    usage: {
      cells: wanted.incident.cells,
      edges: plan.length,
      samples: sampleCount,
      bytes,
      reservedSamples,
      reservedBytes,
    },
  });
}

export type RegionalWindowResult = Awaited<ReturnType<typeof planRegionalWindowField>>;
