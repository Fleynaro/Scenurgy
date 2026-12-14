import { canonicalHash, freezeData } from "@scenurgy/contracts";
import type { Cell } from "@scenurgy/settlement-pack";
import { discoverySide } from "@scenurgy/settlement-pack/regional-discovery";
import type { examineRegionalTerrain } from "../../compute/site/regional-reconnaissance";
import {
  regionalConnectionLimits,
  sampledPermille,
} from "../../compute/site/regional-reconnaissance-graph";
import type { CapturedRegionalWindows } from "../../compute/site/regional-window-plan";

type Scout = Extract<
  Awaited<ReturnType<typeof examineRegionalTerrain>>,
  { kind: "TerrainReconnaissance" }
>;

const edition = "site:sampled-corridor-suggestion/v1";
const same = (a: Cell | undefined, b: Cell | undefined) =>
  a !== undefined && b !== undefined && a[0] === b[0] && a[1] === b[1];
const owner = ([x, z]: Cell): Cell => [
  Math.floor(x / discoverySide),
  Math.floor(z / discoverySide),
];
const stationKey = ([x, z]: Cell) => [x, z].join(":");
const unknown = (reason: "MissingEvidence" | "InvalidSummary") =>
  ({ kind: "Unknown", reason }) as const;

interface SurveyCut {
  readonly lower: Cell;
  readonly upper: Cell;
  /** Only the observed station along this boundary, not a physical road alignment. */
  readonly sampledStation: number;
  readonly sampledGradePermille: number;
}

interface CheckedCorridor {
  readonly id: string;
  readonly cells: readonly Cell[];
  readonly cuts: readonly SurveyCut[];
  readonly sampledLengthMm: number;
  readonly peakGradePermille: number;
}

/** Project a checked signed survey into compact topology; do not run a second
 * search or infer a link between separately dry-looking edges. Only the
 * receiving host can authenticate the original `Scout`; this pure function
 * checks consistency but neither brands authority nor confers write rights.
 * @param report - Independently checked ordinary connected Scout reply.
 * @param wanted - Captured finite union and the same canonical endpoint policy.
 * @param reverse - Display orientation only, never part of corridor identity. */
export async function projectRegionalCorridors(
  report: Scout,
  wanted: CapturedRegionalWindows,
  reverse: boolean,
) {
  const planned = wanted.reconnaissance;
  const demand = planned?.connection;
  const observed = report.policy.connection;
  const connected = report.connection;
  if (
    !planned ||
    !demand ||
    !observed ||
    !connected ||
    !same(demand.ends[0], observed.ends[0]) ||
    !same(demand.ends[1], observed.ends[1]) ||
    !same(demand.ends[0], connected.ends[0]) ||
    !same(demand.ends[1], connected.ends[1]) ||
    observed.alternatives !== demand.alternatives ||
    observed.maxVisits !== demand.maxVisits ||
    report.policy.transverseProbes !== planned.transverseProbes ||
    report.policy.gradePermille !== planned.gradePermille ||
    report.usage.cells !== wanted.incident.cells ||
    report.usage.edges !== wanted.incident.edges.length ||
    report.edges.length !== wanted.incident.edges.length ||
    report.usage.detailPages !== 0 ||
    connected.usage.stationNodes !== wanted.incident.cells * discoverySide ** 2 ||
    connected.usage.visits > demand.maxVisits
  )
    return unknown("InvalidSummary");

  const ends = reverse ? ([demand.ends[1], demand.ends[0]] as const) : demand.ends;
  if (connected.kind === "NoConnectedSamples") {
    if (connected.paths.length || !connected.reason) return unknown("InvalidSummary");
    if (connected.usage.unknown) return unknown("MissingEvidence");
    return { kind: "NoCorridorSuggestions", reason: connected.reason, ends } as const;
  }
  if (!connected.paths.length || connected.paths.length > demand.alternatives)
    return unknown("InvalidSummary");
  const pitch = report.source.chart.pitchMm;
  if (!Number.isSafeInteger(pitch) || pitch < 1) return unknown("InvalidSummary");
  const inside = new Set(wanted.incident.addresses.map(stationKey));
  const alternatives: CheckedCorridor[] = [];
  for (const path of connected.paths) {
    const first = path.stations[0],
      last = path.stations.at(-1);
    if (
      !first ||
      !last ||
      path.stations.length < 2 ||
      path.stations.length - 1 > regionalConnectionLimits.steps ||
      !same(owner(first), demand.ends[0]) ||
      !same(owner(last), demand.ends[1]) ||
      !Number.isSafeInteger(path.peakGradePermille) ||
      path.peakGradePermille < 0 ||
      path.peakGradePermille > planned.gradePermille
    )
      return unknown("InvalidSummary");

    const cells = [owner(first)];
    const cuts: SurveyCut[] = [];
    const visited = new Set<string>();
    for (const [step, here] of path.stations.entries()) {
      const place = owner(here);
      const key = stationKey(here);
      if (!here.every(Number.isSafeInteger) || !inside.has(stationKey(place)) || visited.has(key))
        return unknown("InvalidSummary");
      visited.add(key);
      const next = path.stations[step + 1];
      if (!next) break;
      if (Math.abs(here[0] - next[0]) + Math.abs(here[1] - next[1]) !== 1)
        return unknown("InvalidSummary");
      const into = owner(next);
      if (same(place, into)) continue;

      const claim = path.crossings[cuts.length];
      if (!claim || claim[0] > step) return unknown("MissingEvidence");
      if (claim[0] !== step) return unknown("InvalidSummary");
      const row = report.edges[claim[1]];
      const edge = wanted.incident.edges[claim[1]];
      const run = row?.runs[claim[2]];
      if (!row || !edge || !run || run.gradePermille === null || run.status === "Unknown")
        return unknown("MissingEvidence");
      if (
        row.edge.axis !== edge.axis ||
        row.edge.cut !== edge.cut ||
        !same(row.edge.lower, edge.lower) ||
        !same(row.edge.upper, edge.upper) ||
        !(
          (same(place, edge.lower) && same(into, edge.upper)) ||
          (same(place, edge.upper) && same(into, edge.lower))
        ) ||
        run.status !== "DrySample" ||
        run.profile.length !== 4 ||
        !Number.isSafeInteger(run.gradePermille) ||
        run.gradePermille < 0 ||
        run.gradePermille > path.peakGradePermille
      )
        return unknown("InvalidSummary");
      const tangent = edge.axis === 0 ? 1 : 0;
      const sampledStation = run.profile[1]?.at[tangent];
      if (sampledStation === undefined) return unknown("MissingEvidence");
      let maxRise = 0,
        priorY: number | undefined;
      for (const [index, sample] of run.profile.entries()) {
        if (sample.yMm === null) return unknown("MissingEvidence");
        if (
          sample.at[edge.axis] !== edge.cut + index - 2 ||
          sample.at[tangent] !== sampledStation ||
          !Number.isSafeInteger(sample.yMm) ||
          sample.wet ||
          sample.retained
        )
          return unknown("InvalidSummary");
        if (priorY !== undefined) maxRise = Math.max(maxRise, Math.abs(sample.yMm - priorY));
        priorY = sample.yMm;
      }
      const a = run.profile[1]?.at,
        b = run.profile[2]?.at;
      if (
        !((same(a, here) && same(b, next)) || (same(b, here) && same(a, next))) ||
        sampledPermille(maxRise, pitch) !== run.gradePermille
      )
        return unknown("InvalidSummary");
      cells.push(into);
      cuts.push({
        lower: [...edge.lower],
        upper: [...edge.upper],
        sampledStation,
        sampledGradePermille: run.gradePermille,
      });
    }
    if (!cuts.length || cuts.length !== path.crossings.length) return unknown("InvalidSummary");
    const sampledLengthMm = (path.stations.length - 1) * pitch;
    if (!Number.isSafeInteger(sampledLengthMm)) return unknown("InvalidSummary");
    // The ID describes one canonical coarse path and its sampled cut evidence
    // in this signed source. A different caller order cannot replace it.
    const id = await canonicalHash({ edition, source: report.source, cells, cuts });
    if (alternatives.some((option) => option.id === id)) return unknown("InvalidSummary");
    alternatives.push({
      id,
      cells,
      cuts,
      sampledLengthMm,
      peakGradePermille: path.peakGradePermille,
    });
  }

  alternatives.sort(
    (a, b) =>
      a.sampledLengthMm - b.sampledLengthMm ||
      a.peakGradePermille - b.peakGradePermille ||
      (a.id < b.id ? -1 : 1),
  );
  // Existing output remains byte-for-byte unchanged. This detached view
  // describes only sampled travel through a requested finite union.
  return freezeData({
    kind: "CorridorSuggestions" as const,
    edition,
    ends,
    alternatives: alternatives.map(({ cells, cuts, ...info }) => ({
      ...info,
      cells: reverse ? [...cells].reverse() : cells,
      cuts: reverse ? [...cuts].reverse() : cuts,
    })),
  });
}
