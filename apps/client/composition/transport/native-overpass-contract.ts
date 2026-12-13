import { freezeData, parseLocalId, parseSymbol } from "@scenurgy/contracts";
import type { DurableId, GenerationIR } from "@scenurgy/contracts";
import type { Cell } from "@scenurgy/settlement-pack";
import type { SiteProviderPack } from "@scenurgy/settlement-pack/specialists";
import type { WorldHead } from "@scenurgy/world";
import { nativeRouteDraft, readNativeRouteFields } from "./native-connect-contract";

export interface NativeOverpassDemand {
  /** Address of the retained road; the lower road is owned by the original Site. */
  readonly station: Cell;
  readonly lowerAxis: 0 | 1;
  readonly lowerWidthMm: number;
  readonly lowerHeadroomMm: number;
  readonly lowerReachMm: number;
  readonly upperWidthMm: number;
  readonly upperHeadroomMm: number;
  readonly spanMm: number;
  /** Proposed top above this dry station's bedding, not above nominal pavement. */
  readonly riseMm: number;
  readonly slabMm: number;
}
const namespace = "routeoverpass";
const sym = (label: string) => parseSymbol(namespace + ":" + label, "");
const scalar = { kind: "number" } as const;
export const routeOverpass = freezeData({
  namespace,
  role: parseLocalId("connector", ""),
  operation: sym("cross"),
  type: sym("Span"),
  provider: sym("build.separated"),
  material: sym("concrete"),
  finish: sym("finish"),
  static: sym("immobile"),
});
export const nativeOverpassSitePack: SiteProviderPack = freezeData({
  namespace,
  version: "1.0.0",
  recipes: [],
  externalStock: [
    {
      provider: routeOverpass.provider,
      output: routeOverpass.type,
      version: "separated-contact/1",
    },
  ],
  symbols: [
    { id: routeOverpass.type, kind: "type", label: "Supported independent overpass" },
    {
      id: routeOverpass.provider,
      kind: "provider",
      label: "Native Routes two-height crossing",
      outputs: [routeOverpass.type],
    },
    {
      id: routeOverpass.operation,
      kind: "operation",
      label: "Cross over an unchanged surveyed lower road",
      signature: {
        args: [
          scalar,
          scalar,
          scalar,
          scalar,
          scalar,
          scalar,
          scalar,
          scalar,
          scalar,
          scalar,
          scalar,
        ],
        result: { kind: "boolean" },
      },
    },
    ...[routeOverpass.material, routeOverpass.finish, routeOverpass.static].map((id) => ({
      id,
      kind: "value" as const,
      label: id,
    })),
  ],
  usage: {
    [routeOverpass.operation]:
      "Explicit reviewed opt-in. Site station X,Z, lower axis (0=X, 1=Z), lower width, headroom and half-reach in mm, upper width and headroom in mm, span, rise above dry bed and slab depth in mm. No connected ramps or traffic.",
  },
});

export function nativeOverpassDraft(
  head: WorldHead,
  command: DurableId,
  input: NativeOverpassDemand,
) {
  return nativeRouteDraft(head, command, routeOverpass, overpassParameters(input));
}

/** @param input - Dimensions shared by independent and approached crossings.
 * @returns The exact ordered numeric arguments of the crossing itself. */
export function overpassParameters(input: NativeOverpassDemand) {
  return [
    ...input.station,
    input.lowerAxis,
    input.lowerWidthMm,
    input.lowerHeadroomMm,
    input.lowerReachMm,
    input.upperWidthMm,
    input.upperHeadroomMm,
    input.spanMm,
    input.riseMm,
    input.slabMm,
  ];
}
/** @param args - Normalized scalar values, never asset geometry or author permission.
 * @returns The bounded crossing dimensions with no default substitution. */
export function readOverpassParameters(args: readonly unknown[]): NativeOverpassDemand | undefined {
  if (args.length !== 11) return;
  const [
    x,
    z,
    lowerAxis,
    lowerWidthMm,
    lowerHeadroomMm,
    lowerReachMm,
    upperWidthMm,
    upperHeadroomMm,
    spanMm,
    riseMm,
    slabMm,
  ] = args;
  const metric = (n: unknown, lo: number, hi: number, quantum: number): n is number =>
    typeof n === "number" && Number.isSafeInteger(n) && n >= lo && n <= hi && n % quantum === 0;
  if (
    !metric(x, 1, 46, 1) ||
    !metric(z, 1, 46, 1) ||
    (lowerAxis !== 0 && lowerAxis !== 1) ||
    !metric(lowerWidthMm, 2000, 4000, 250) ||
    !metric(upperWidthMm, 2000, 4000, 250) ||
    !metric(lowerHeadroomMm, 1500, 5500, 125) ||
    !metric(upperHeadroomMm, 1500, 5500, 125) ||
    !metric(lowerReachMm, 1500, 8000, 125) ||
    lowerReachMm < upperWidthMm / 2 ||
    !metric(spanMm, 8000, 24000, 2000) ||
    !metric(riseMm, 2500, 8000, 125) ||
    !metric(slabMm, 250, 1000, 125)
  )
    return;
  return {
    station: [x, z],
    lowerAxis,
    lowerWidthMm,
    lowerHeadroomMm,
    lowerReachMm,
    upperWidthMm,
    upperHeadroomMm,
    spanMm,
    riseMm,
    slabMm,
  };
}
export function readOverpassDemand(ir: GenerationIR) {
  const row = readNativeRouteFields(ir, routeOverpass);
  return row && readOverpassParameters(row);
}
export function readOverpassReceipt(record: Record<string, unknown>) {
  const station = record.station;
  if (!Array.isArray(station) || station.length !== 2) return;
  return readOverpassParameters([
    ...(station as readonly unknown[]),
    record.lowerAxis,
    record.lowerWidthMm,
    record.lowerHeadroomMm,
    record.lowerReachMm,
    record.upperWidthMm,
    record.upperHeadroomMm,
    record.spanMm,
    record.riseMm,
    record.slabMm,
  ]);
}
