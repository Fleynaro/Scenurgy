import { freezeData, parseLocalId, parseSymbol } from "@scenurgy/contracts";
import type { DurableId, GenerationIR } from "@scenurgy/contracts";
import type { SiteProviderPack } from "@scenurgy/settlement-pack/specialists";
import type { WorldHead } from "@scenurgy/world";
import { nativeRouteDraft, readNativeRouteFields } from "./native-connect-contract";
import {
  overpassParameters,
  readOverpassParameters,
  readOverpassReceipt,
  type NativeOverpassDemand,
} from "./native-overpass-contract";

/** One supported straight approach to an explicitly requested upper crossing.
 * It does not imply a connection to, or modification of, the lower route. */
export interface NativeApproachDemand extends NativeOverpassDemand {
  /** Signed direction outward from the selected upper end. */
  readonly end: -1 | 1;
  /** Horizontal run and drop from the upper pavement datum, in millimetres. */
  readonly approachRunMm: number;
  readonly approachDropMm: number;
  readonly gradePermille: number;
}
const namespace = "routeapproach";
const sym = (label: string) => parseSymbol(namespace + ":" + label, "");
const scalar = { kind: "number" } as const;
export const routeApproach = freezeData({
  namespace,
  role: parseLocalId("connector", ""),
  operation: sym("span"),
  type: sym("Span"),
  provider: sym("build.supported-grade"),
  material: sym("concrete"),
  finish: sym("finish"),
  static: sym("immobile"),
});
export const nativeApproachSitePack: SiteProviderPack = freezeData({
  namespace,
  version: "1.0.0",
  recipes: [],
  externalStock: [
    {
      provider: routeApproach.provider,
      output: routeApproach.type,
      version: "approach-slab/1",
    },
  ],
  symbols: [
    { id: routeApproach.type, kind: "type", label: "Crossing with a verified grade approach" },
    {
      id: routeApproach.provider,
      kind: "provider",
      label: "Native Routes grade approach and supported span",
      outputs: [routeApproach.type],
    },
    {
      id: routeApproach.operation,
      kind: "operation",
      label: "Cross a retained lower route with one measured approach from above",
      signature: {
        args: Array.from({ length: 15 }, () => scalar),
        result: { kind: "boolean" },
      },
    },
    ...[routeApproach.material, routeApproach.finish, routeApproach.static].map((id) => ({
      id,
      kind: "value" as const,
      label: id,
    })),
  ],
  usage: {
    [routeApproach.operation]:
      "Explicit reviewed opt-in. Site station X,Z, lower axis (0=X, 1=Z), lower width, headroom and half-reach, then upper width and headroom, span, rise above dry bed and slab depth, outbound upper end sign (-1 or +1), then approach run, drop and maximum grade (permille). Lengths are mm. Lower infrastructure remains unchanged.",
  },
});

/** @param head - Original World revision. @param command - Ordinary command ID.
 * @param input - Exact crossing and approach demand. @returns The shared wire draft. */
export function nativeApproachDraft(
  head: WorldHead,
  command: DurableId,
  input: NativeApproachDemand,
) {
  return nativeRouteDraft(head, command, routeApproach, [
    ...overpassParameters(input),
    input.end,
    input.approachRunMm,
    input.approachDropMm,
    input.gradePermille,
  ]);
}

/** @param cross - Independently validated underpass demand. @param rest - Four
 * authored approach fields, in end/run/drop/grade order. @returns The bounded input. */
function approach(cross: NativeOverpassDemand | undefined, rest: readonly unknown[]) {
  if (!cross || rest.length !== 4) return;
  const [end, approachRunMm, approachDropMm, gradePermille] = rest;
  const measure = (n: unknown, low: number, high: number, step = 1): n is number =>
    typeof n === "number" && Number.isSafeInteger(n) && n >= low && n <= high && n % step === 0;
  if (
    (end !== -1 && end !== 1) ||
    !measure(approachRunMm, 8000, 24000, 125) ||
    !measure(approachDropMm, 250, 4000, 125) ||
    !measure(gradePermille, 50, 250)
  )
    return;
  return {
    ...cross,
    end,
    approachRunMm,
    approachDropMm,
    gradePermille,
  } satisfies NativeApproachDemand;
}

/** @param ir - Already admitted exact World requirements. @returns One demand or a refusal. */
export function readApproachDemand(ir: GenerationIR) {
  const row = readNativeRouteFields(ir, routeApproach);
  return row && approach(readOverpassParameters(row.slice(0, 11)), row.slice(11));
}

/** @param record - Compact retained demand. @returns The same normalized geometric input. */
export function readApproachReceipt(record: Record<string, unknown>) {
  return approach(readOverpassReceipt(record), [
    record.end,
    record.approachRunMm,
    record.approachDropMm,
    record.gradePermille,
  ]);
}
