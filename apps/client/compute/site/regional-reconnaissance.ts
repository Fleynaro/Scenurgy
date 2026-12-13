import { canonicalHash, canonicalJson, freezeData } from "@scenurgy/contracts";
import type { Cell } from "@scenurgy/settlement-pack";
import { centeredSiteClaimChart, type SiteFrontier } from "@scenurgy/settlement-pack/frontier";
import {
  discoverySide,
  siteDiscoveryPartition,
  type DiscoveryAnchor,
} from "@scenurgy/settlement-pack/regional-discovery";
import type { CapturedRegionalWindows } from "./regional-window-plan";
import { record } from "./wire";

export const regionalReconnaissanceEdition = "site:terrain-reconnaissance/v1";
const centres = discoverySide - 2;
const steps = [1, 3, 5, 9, 11, 13] as const;
const offsets = [-2, -1, 0, 1] as const;

/** Explicit finite terrain screening only. This is not a continuation
 * clause, settlement demand, availability proof or publication policy. */
export interface RegionalReconnaissance {
  readonly kind: typeof regionalReconnaissanceEdition;
  readonly transverseProbes: number;
  readonly gradePermille: number;
}

/** @param raw - Data before async work or allocation. @returns A bounded,
 * explicit observation mode, not a fallback when authored policy is missing. */
export function readRegionalReconnaissance(raw: unknown): RegionalReconnaissance | undefined {
  if (!record(raw) || Object.keys(raw).length !== 3 || raw.kind !== regionalReconnaissanceEdition)
    return;
  const { transverseProbes, gradePermille } = raw;
  if (
    typeof transverseProbes !== "number" ||
    !Number.isSafeInteger(transverseProbes) ||
    transverseProbes < 1 ||
    transverseProbes > 4 ||
    typeof gradePermille !== "number" ||
    !Number.isSafeInteger(gradePermille) ||
    gradePermille < 0 ||
    gradePermille > 1000
  )
    return;
  return freezeData({ kind: regionalReconnaissanceEdition, transverseProbes, gradePermille });
}

export const reconnaissanceEdgeCharge = (policy: RegionalReconnaissance) => ({
  samples: offsets.length * policy.transverseProbes,
  // Charge the identity, review status, four signed samples per probe, the
  // optional winner and all JSON delimiters. Verify real UTF-8 before transfer.
  bytes: 680 + 632 * policy.transverseProbes,
});

const refused = (reason: "BudgetExceeded" | "IncompleteContext") =>
  ({ kind: "Refused", reason }) as const;

/** Screen a few reproducible straight strips across each shared coarse edge.
 * Only the original signed field is sampled: no road, grade surface, port,
 * construction body, adjoining path, approach destination or resident page
 * is built. A missing or dry-looking sample is not a claim of available land. */
export async function examineRegionalTerrain(
  anchor: DiscoveryAnchor,
  field: SiteFrontier,
  recipe: string,
  wanted: CapturedRegionalWindows,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const policy = wanted.reconnaissance;
  const chart = centeredSiteClaimChart(field.plan);
  if (!policy || !chart) return refused("IncompleteContext");
  const { reservedSamples, reservedBytes } = wanted;
  const basis = {
    ...anchor,
    edition: regionalReconnaissanceEdition,
    partition: siteDiscoveryPartition,
    chart,
  };
  const source = { ...basis, recipe };
  let n = 0;
  const sample = (at: Cell) => {
    n++;
    const s = field.sample(...at);
    const y = Math.round(s.y * 1000);
    return {
      at,
      yMm: Number.isSafeInteger(y) ? y || 0 : null,
      wet: s.water,
      // An original survey sample remains a protected control even if just
      // grass was drawn there. Outside it, honor real carried port/exclusion tags.
      retained: !!(
        s.port ||
        s.excluded ||
        s.road ||
        s.bridge ||
        at.every((v) => v >= 0 && v < field.plan.size)
      ),
    };
  };
  type Edge = CapturedRegionalWindows["incident"]["edges"][number];
  const screen = async (edge: Edge) => {
    const id = await canonicalHash({ basis, edge });
    signal.throwIfAborted();
    const tangent = edge.axis === 0 ? 1 : 0;
    const seedSlot = Number.parseInt(id.slice(0, 4), 16) % centres;
    // Every stride is coprime to 14, so increasing the cap keeps all prior
    // slots and adds a distinct candidate rather than sampling one twice.
    const stride = steps[Number.parseInt(id.slice(4, 6), 16) % steps.length] ?? 1;
    const runs = Array.from({ length: policy.transverseProbes }, (_, i) => {
      const station = edge.lower[tangent] * discoverySide + 1 + ((seedSlot + i * stride) % centres);
      const profile = offsets.map((d) =>
        sample(edge.axis === 0 ? [edge.cut + d, station] : [station, edge.cut + d]),
      );
      let rise = 0;
      let complete = true;
      for (let j = 1; j < profile.length; j++) {
        const a = profile[j - 1]?.yMm,
          b = profile[j]?.yMm;
        if (a == null || b == null) complete = false;
        else rise = Math.max(rise, Math.abs(b - a));
      }
      // Two height roundings together can hide up to 1 mm of rising ground.
      // This is a conservative sampled station difference, not mesh grade.
      const grade = complete ? Math.ceil((1000 * (rise + 1)) / chart.pitchMm) : null;
      const status = profile.some(({ retained }) => retained)
        ? "Preserve"
        : grade === null
          ? "Unknown"
          : profile.some(({ wet }) => wet)
            ? "Wet"
            : grade > policy.gradePermille
              ? "Grade"
              : "DrySample";
      return { station, gradePermille: grade, status, profile };
    });
    // Stable seeded order breaks grade ties. Probe count does not pick the
    // previous winner by fiat; extra terrain can improve the screen.
    const selected = runs.reduce<(typeof runs)[number] | undefined>(
      (best, run) =>
        run.status === "DrySample" &&
        (run.gradePermille ?? Infinity) < (best?.gradePermille ?? Infinity)
          ? run
          : best,
      undefined,
    );
    const body = {
      id,
      edge,
      kind: selected ? ("DrySampleOpportunity" as const) : ("NoSupportedSample" as const),
      cutMm: chart.originMm[edge.axis] + edge.cut * chart.pitchMm,
      ...(selected && { selected: selected.station }),
      runs,
    };
    return { ...body, digest: await canonicalHash(body) };
  };
  const edges: Awaited<ReturnType<typeof screen>>[] = [];
  for (const edge of wanted.incident.edges) {
    edges.push(await screen(edge));
    signal.throwIfAborted();
  }
  const body = { source, policy, edges };
  const bytes = new TextEncoder().encode(canonicalJson(body)).byteLength;
  if (n > reservedSamples || bytes > reservedBytes) return refused("BudgetExceeded");
  const digest = await canonicalHash(body);
  signal.throwIfAborted();
  return freezeData({
    kind: "TerrainReconnaissance" as const,
    ...body,
    digest,
    usage: {
      cells: wanted.incident.cells,
      edges: edges.length,
      samples: n,
      detailPages: 0,
      bytes,
      reservedSamples,
      reservedBytes,
    },
  });
}
