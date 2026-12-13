import { freezeData, parseLocalId, parseSymbol } from "@scenurgy/contracts";
import type { DurableId, GenerationIR } from "@scenurgy/contracts";
import type { Cell } from "@scenurgy/settlement-pack";
import type { SiteProviderPack } from "@scenurgy/settlement-pack/specialists";
import type { WorldHead } from "@scenurgy/world";
import { nativeRouteDraft, readNativeRouteFields } from "./native-connect-contract";
import {
  overpassParameters,
  readOverpassParameters,
  readOverpassReceipt,
  type NativeOverpassDemand,
} from "./native-overpass-contract";

/** One new upper span and a true physical link to a separately retained pavement end. */
export interface NativeGroundLinkDemand extends NativeOverpassDemand {
  /** Address of a free lower stub, not the underpassing through-road or a new pavement grant. */
  readonly terminal: Cell;
  /** Hard absolute rise/run × 1000. Width and headroom flow down from the upper approach. */
  readonly gradePermille: number;
}

const namespace = "routeground";
const sym = (label: string) => parseSymbol(namespace + ":" + label, "");
const scalar = { kind: "number" } as const;
export const routeGround = freezeData({
  namespace,
  role: parseLocalId("connector", ""),
  operation: sym("reach"),
  type: sym("ConnectedSpan"),
  provider: sym("build.retained-grade"),
  material: sym("concrete"),
  finish: sym("finish"),
  static: sym("immobile"),
});
export const nativeGroundLinkSitePack: SiteProviderPack = freezeData({
  namespace,
  version: "1.0.0",
  recipes: [],
  externalStock: [
    {
      provider: routeGround.provider,
      output: routeGround.type,
      version: "flat-retained-grade/1",
    },
  ],
  symbols: [
    { id: routeGround.type, kind: "type", label: "Supported grade with a connected upper span" },
    {
      id: routeGround.provider,
      kind: "provider",
      label: "Literal grade link to a native Routes crossing",
      outputs: [routeGround.type],
    },
    {
      id: routeGround.operation,
      kind: "operation",
      label: "Join a true surveyed lower free end to an upper crossing without changing old roads",
      signature: {
        args: Array.from({ length: 14 }, () => scalar),
        result: { kind: "boolean" },
      },
    },
    ...[routeGround.material, routeGround.finish, routeGround.static].map((id) => ({
      id,
      kind: "value" as const,
      label: id,
    })),
  ],
  usage: {
    [routeGround.operation]:
      "Reviewed opt-in: Site station X,Z, lower axis (0=X, 1=Z), lower width, headroom and half-reach, upper width and headroom, span, rise above dry bed and slab depth (lengths in mm), then a separate free lower stub X,Z and hard max grade (permille). Same-width aligned ends on verified dry land only.",
  },
});

/** @param head - Exact immutable World revision. @param command - Ordinary command ID.
 * @param input - Scope, both terminal addresses and hard profile. @returns The shared wire draft. */
export function nativeGroundLinkDraft(
  head: WorldHead,
  command: DurableId,
  input: NativeGroundLinkDemand,
) {
  return nativeRouteDraft(head, command, routeGround, [
    ...overpassParameters(input),
    ...input.terminal,
    input.gradePermille,
  ]);
}

/** @param crossing - Revalidated bounded overpass geometry input. @param terminal -
 * The untrusted terminal address. @param grade - The hard actual slope limit.
 * @returns Exact local intent or refusal. No coordinates or rights are minted here. */
function link(
  crossing: NativeOverpassDemand | undefined,
  terminal: unknown,
  grade: unknown,
): NativeGroundLinkDemand | undefined {
  const integer = (n: unknown, min: number, max: number): n is number =>
    typeof n === "number" && Number.isSafeInteger(n) && n >= min && n <= max;
  if (
    !crossing ||
    !Array.isArray(terminal) ||
    terminal.length !== 2 ||
    !integer(terminal[0], 1, 46) ||
    !integer(terminal[1], 1, 46) ||
    !integer(grade, 50, 150) ||
    (terminal[0] === crossing.station[0] && terminal[1] === crossing.station[1])
  )
    return;
  return { ...crossing, terminal: [terminal[0], terminal[1]], gradePermille: grade };
}

/** @param ir - Admitted exact World requirements. @returns This edition's bounded route intent. */
export function readGroundLinkDemand(ir: GenerationIR) {
  const row = readNativeRouteFields(ir, routeGround);
  return row && row.length === 14
    ? link(readOverpassParameters(row.slice(0, 11)), row.slice(11, 13), row[13])
    : undefined;
}

/** @param record - Retained compact demand. @returns The same normalized scope on cold replay. */
export function readGroundLinkReceipt(record: Record<string, unknown>) {
  return link(readOverpassReceipt(record), record.terminal, record.gradePermille);
}
