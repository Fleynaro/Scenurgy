import {
  freezeData,
  parseLocalId,
  parseSymbol,
  type DurableId,
  type GenerationIR,
} from "@scenurgy/contracts";
import type { SiteProviderPack } from "@scenurgy/settlement-pack/specialists";
import type { WorldHead } from "@scenurgy/world";
import { nativeRouteDraft, readNativeRouteFields } from "../native-connect-contract";
import {
  overpassParameters,
  readOverpassParameters,
  readOverpassReceipt,
  type NativeOverpassDemand,
} from "../native-overpass-contract";

/** Require an uninterrupted through passage between already owned stops.
 * Neither unverified endpoint poses nor a builder name are Director input. */
export interface UrbanThroughDemand extends NativeOverpassDemand {
  /** Hard upper bound for each ramp in parts per thousand, not their mean. */
  readonly gradePermille: number;
}

const namespace = "routethrough";
const sym = (label: string) => parseSymbol(namespace + ":" + label, "");
export const routeThrough = freezeData({
  namespace,
  role: parseLocalId("connector", ""),
  operation: sym("connect"),
  type: sym("Through"),
  provider: sym("build.retained-through"),
  material: sym("concrete"),
  finish: sym("finish"),
  static: sym("immobile"),
});
export const urbanThroughSitePack: SiteProviderPack = freezeData({
  namespace,
  version: "1.0.0",
  recipes: [],
  externalStock: [
    {
      provider: routeThrough.provider,
      output: routeThrough.type,
      version: "two-ended-retained-grade/1",
    },
  ],
  symbols: [
    { id: routeThrough.type, kind: "type", label: "Through crossing with two grounded approaches" },
    {
      id: routeThrough.provider,
      kind: "provider",
      label: "Native Routes span and both supported grades",
      outputs: [routeThrough.type],
    },
    {
      id: routeThrough.operation,
      kind: "operation",
      label: "Connect two existing opposed street ends over a populated district outlet",
      signature: {
        args: Array.from({ length: 12 }, () => ({ kind: "number" }) as const),
        result: { kind: "boolean" },
      },
    },
    ...[routeThrough.material, routeThrough.finish, routeThrough.static].map((id) => ({
      id,
      kind: "value" as const,
      label: id,
    })),
  ],
  usage: {
    [routeThrough.operation]:
      "Reviewed local through crossing over a retained populated district arm. Existing Site station X,Z and lower axis (0=X,1=Z); lower width, headroom and half-reach, upper width and headroom, span, rise above dry bed and slab depth (lengths in mm), then maximum grade of either approach in permille (50–150). Keep both real pre-existing free ends. Requires two opposed stubs on flat dry land, no traffic or turning grant.",
  },
});

/** @param head - Current first survey. @param command - Exact command ID.
 * @param d - Authored metric bounds. @returns The ordinary reviewed draft. */
export function urbanThroughDraft(head: WorldHead, command: DurableId, d: UrbanThroughDemand) {
  return nativeRouteDraft(head, command, routeThrough, [...overpassParameters(d), d.gradePermille]);
}

function both(
  crossing: NativeOverpassDemand | undefined,
  grade: unknown,
): UrbanThroughDemand | undefined {
  if (
    !crossing ||
    typeof grade !== "number" ||
    !Number.isSafeInteger(grade) ||
    grade < 50 ||
    grade > 150
  )
    return;
  return { ...crossing, gradePermille: grade };
}

/** @param ir - Canonical admitted requirement. @returns One complete scope or no authority. */
export function readThroughDemand(ir: GenerationIR) {
  const parts = readNativeRouteFields(ir, routeThrough);
  return parts?.length === 12
    ? both(readOverpassParameters(parts.slice(0, 11)), parts[11])
    : undefined;
}

/** @param record - Untrusted receipt data. @returns The original intent;
 * neither derived height nor winning endpoints can be injected on replay. */
export function readThroughReceipt(record: Record<string, unknown>) {
  return both(readOverpassReceipt(record), record.gradePermille);
}
