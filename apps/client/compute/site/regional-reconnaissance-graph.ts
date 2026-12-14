import type { Cell } from "@scenurgy/settlement-pack";
import { discoverySide } from "@scenurgy/settlement-pack/regional-discovery";
import type {
  RegionalConnectionDemand,
  TerrainReconSample,
  TerrainScoutEdge,
} from "./regional-reconnaissance";

const area = discoverySide ** 2;
const neighbours = [
  [-1, 0],
  [0, -1],
  [0, 1],
  [1, 0],
] as const;
const fan = neighbours.length;
const unit = (x: number) => Math.floor(x / discoverySide);
const address = (cell: Cell) => cell.join(":");
export const regionalConnectionLimits = Object.freeze({
  cells: 8,
  edges: 32,
  visits: 16_384,
  steps: 256,
});

/** A signed station height rounding can hide up to 1 mm in the pair. */
export const sampledPermille = (riseMm: number, pitchMm: number) =>
  Math.ceil((1000 * (riseMm + 1)) / pitchMm);

export const connectionCharge = (cells: number, routes: number) => ({
  samples: cells * area,
  // Two signed station coordinates plus a compact boundary tuple per step;
  // unlike full graph nodes/links, only requested route witnesses transfer.
  bytes: 2304 + routes * (regionalConnectionLimits.steps + 1) * 46,
});

/** [path index before seam, index in outer checked edges, index in that edge's runs]. */
type Crossing = readonly [number, number, number];
interface SampleRoute {
  readonly stations: readonly Cell[];
  readonly crossings: readonly Crossing[];
  readonly peakGradePermille: number;
}

/** @param cells - Exact captured union, never its enclosing fill or an
 * inferred route corridor. @param edges - Independent canonical seam strips.
 * @returns Only bounded connectivity in the sampled signed station graph.
 * The links say nothing about continuous ground, real alignment, road width,
 * obstruction clearance, excavation, destinations or write permission. */
export async function connectRegionalTerrain(
  cells: readonly Cell[],
  edges: readonly TerrainScoutEdge[],
  demand: RegionalConnectionDemand,
  gradeCap: number,
  pitchMm: number,
  sample: (point: Cell) => TerrainReconSample,
  signal: AbortSignal,
) {
  if (
    cells.length > regionalConnectionLimits.cells ||
    edges.length > regionalConnectionLimits.edges
  )
    return { kind: "Refused", reason: "BudgetExceeded" } as const;
  const bases = new Map(cells.map((cell, i) => [address(cell), i * area]));
  const node = (x: number, z: number) => {
    const cx = unit(x),
      cz = unit(z);
    const base = bases.get(address([cx, cz]));
    return base === undefined
      ? -1
      : base + (z - cz * discoverySide) * discoverySide + (x - cx * discoverySide);
  };
  const count = cells.length * area;
  const basis = (index: number) => index - (index % area);
  const station = (i: number): Cell => {
    const cell = cells[Math.floor(i / area)];
    if (!cell) throw Error("Station outside the captured region graph");
    return [
      cell[0] * discoverySide + (i % discoverySide),
      cell[1] * discoverySide + Math.floor((i % area) / discoverySide),
    ];
  };
  const dry = new Uint8Array(count),
    heights = new Float64Array(count);
  const to = new Int32Array(count * fan).fill(-1),
    grades = new Uint16Array(count * fan);
  const census = { dry: 0, wet: 0, protected: 0, unknown: 0, gradeLinks: 0, seamRuns: 0 };
  for (let i = 0; i < count; i++) {
    if (i % area === 0) {
      // Give cancellation messages a task boundary between local regions.
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      signal.throwIfAborted();
    }
    const observed = sample(station(i));
    if (observed.wet) census.wet++;
    else if (observed.retained) census.protected++;
    else if (observed.yMm === null) census.unknown++;
    else {
      dry[i] = 1;
      heights[i] = observed.yMm;
      census.dry++;
    }
  }
  const links = new Map<number, { edge: number; run: number }>();
  for (let i = 0; i < count; i++) {
    if (!dry[i]) continue;
    const [x, z] = station(i);
    for (const [direction, [dx, dz]] of neighbours.entries()) {
      const j = node(x + dx, z + dz);
      if (j < 0 || !dry[j] || basis(j) !== basis(i)) continue;
      const grade = sampledPermille(Math.abs(Number(heights[i]) - Number(heights[j])), pitchMm);
      if (grade > gradeCap) {
        if (i < j) census.gradeLinks++;
      } else {
        to[i * fan + direction] = j;
        grades[i * fan + direction] = grade;
      }
    }
  }
  // A shared crossing is never obtained just by finding two adjacent dry
  // nodes. It must also pass the original independent four-station sample.
  for (const [edgeIndex, edge] of edges.entries()) {
    if (!bases.has(address(edge.edge.lower)) || !bases.has(address(edge.edge.upper))) continue;
    for (const [runIndex, run] of edge.runs.entries()) {
      if (run.status !== "DrySample" || run.gradePermille === null) continue;
      const a = run.profile[1],
        b = run.profile[2];
      if (!a || !b) continue;
      const lo = node(...a.at),
        hi = node(...b.at);
      if (lo < 0 || hi < 0 || !dry[lo] || !dry[hi]) continue;
      const direction = edge.edge.axis === 0 ? 3 : 2;
      const forward = lo * fan + direction,
        reverse = hi * fan + (fan - 1 - direction);
      for (const [slot, dest] of [
        [forward, hi],
        [reverse, lo],
      ] as const) {
        to[slot] = dest;
        grades[slot] = run.gradePermille;
        links.set(slot, { edge: edgeIndex, run: runIndex });
      }
      census.seamRuns++;
    }
  }
  // Both candidates use the exact same representative of each coarse point.
  // Pick nearest dry to the centre with a stable row-order tie break.
  const endpoint = (point: Cell) => {
    const base = bases.get(address(point));
    if (base === undefined) return -1;
    let best = -1,
      distance = Infinity;
    const centre = (discoverySide - 1) / 2;
    for (let i = 0; i < area; i++) {
      if (!dry[base + i]) continue;
      const delta =
        ((i % discoverySide) - centre) ** 2 + (Math.floor(i / discoverySide) - centre) ** 2;
      if (delta < distance) {
        distance = delta;
        best = base + i;
      }
    }
    return best;
  };
  const from = endpoint(demand.ends[0]),
    end = endpoint(demand.ends[1]);
  let visits = 0;
  const previous = new Int32Array(count),
    queue = new Int32Array(count),
    arrivals = new Uint8Array(count);
  const find = (exclude?: number) => {
    previous.fill(-1);
    previous[from] = from;
    queue[0] = from;
    let next = 1;
    for (let i = 0; i < next; i++) {
      if (++visits > demand.maxVisits) return "BudgetExceeded" as const;
      const here = Number(queue[i]);
      if (here === end) {
        const ordered: Cell[] = [],
          crossings: Crossing[] = [];
        let peakGradePermille = 0;
        for (let n = end; ; ) {
          ordered.push(station(n));
          if (ordered.length > regionalConnectionLimits.steps + 1) return "BudgetExceeded" as const;
          if (n === from) break;
          const parent = Number(previous[n]),
            slot = parent * fan + Number(arrivals[n]);
          const link = links.get(slot);
          if (link) crossings.push([ordered.length, link.edge, link.run]);
          peakGradePermille = Math.max(peakGradePermille, Number(grades[slot]));
          n = parent;
        }
        return {
          stations: ordered.reverse(),
          crossings: crossings
            .reverse()
            .map(([step, edge, run]): Crossing => [ordered.length - step - 1, edge, run]),
          peakGradePermille,
        } satisfies SampleRoute;
      }
      for (let direction = 0; direction < fan; direction++) {
        const slot = here * fan + direction,
          there = Number(to[slot]);
        if (
          there < 0 ||
          previous[there] !== -1 ||
          (exclude !== undefined && links.get(slot)?.edge === exclude)
        )
          continue;
        previous[there] = here;
        arrivals[there] = direction;
        queue[next++] = there;
      }
    }
    return undefined;
  };
  const result = (
    kind: "ConnectedSamples" | "NoConnectedSamples",
    paths: readonly SampleRoute[],
    reason?: "Endpoint" | "Disconnected",
  ) => ({
    kind,
    ends: demand.ends,
    paths,
    ...(reason && { reason }),
    usage: { ...census, visits, stationNodes: count },
  });
  if (from < 0 || end < 0) return result("NoConnectedSamples", [], "Endpoint");
  const first = find();
  if (first === "BudgetExceeded") return { kind: "Refused", reason: "BudgetExceeded" } as const;
  if (!first) return result("NoConnectedSamples", [], "Disconnected");
  if (demand.alternatives === 2) {
    // Only count an alternative with a different set/order of coarse
    // crossings, not a shifted centreline using the same primary road edge.
    for (const skip of new Set(first.crossings.map(([, edge]) => edge))) {
      signal.throwIfAborted();
      const second = find(skip);
      if (second === "BudgetExceeded")
        return { kind: "Refused", reason: "BudgetExceeded" } as const;
      if (second) return result("ConnectedSamples", [first, second]);
    }
  }
  return result("ConnectedSamples", [first]);
}
