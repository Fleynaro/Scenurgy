import { freezeData, parseLocalId, parseSymbol } from "@scenurgy/contracts";
import type { DurableId, GenerationIR } from "@scenurgy/contracts";
import type { SiteProviderPack } from "@scenurgy/settlement-pack/specialists";
import type { WorldHead } from "@scenurgy/world";
import {
  nativeRouteDraft,
  nativeTerminalReceiptFields,
  normalizeNativeDemand,
  readNativeRouteFields,
} from "./native-connect-contract";
import type { NativeConnectDemand } from "./native-connect-geometry";

/** The retained wet layer cannot certify a submerged solid footing. Keep
 * positive authored pier counts, but refuse rather than silently dropping them. */
export interface NativeBridgeDemand extends NativeConnectDemand {
  readonly clearanceMm: number;
  readonly bearingMm: number;
  readonly slabMm: number;
  readonly piers: number;
}

const namespace = "routebridge";
const sym = (label: string) => parseSymbol(namespace + ":" + label, "");
const scalar = { kind: "number" } as const;
export const routeBridge = freezeData({
  namespace,
  role: parseLocalId("connector", ""),
  operation: sym("cross"),
  type: sym("Span"),
  provider: sym("build.clear-span"),
  material: sym("concrete"),
  finish: sym("finish"),
  static: sym("immobile"),
});

export const nativeBridgeSitePack: SiteProviderPack = freezeData({
  namespace,
  version: "1.0.0",
  recipes: [],
  externalStock: [
    { provider: routeBridge.provider, output: routeBridge.type, version: "wet-contact/1" },
  ],
  symbols: [
    { id: routeBridge.type, kind: "type", label: "Clear-span crossing" },
    {
      id: routeBridge.provider,
      kind: "provider",
      label: "Native Routes supported bridge",
      outputs: [routeBridge.type],
    },
    {
      id: routeBridge.operation,
      kind: "operation",
      label: "Join surveyed roads over wet ground",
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
    ...[routeBridge.material, routeBridge.finish, routeBridge.static].map((id) => ({
      id,
      kind: "value" as const,
      label: id,
    })),
  ],
  usage: {
    [routeBridge.operation]:
      "Explicit opt-in. Two surveyed (X,Z) road ends, width and headroom in mm, grade in parts per thousand, water clearance, bank bearing length and slab depth in mm, and pier count (zero until actual submerged solid seats can be verified).",
  },
});

export function nativeBridgeDraft(head: WorldHead, command: DurableId, input: NativeBridgeDemand) {
  return nativeRouteDraft(head, command, routeBridge, [
    ...input.stations[0],
    ...input.stations[1],
    input.widthMm,
    input.headroomMm,
    input.gradePermille,
    input.clearanceMm,
    input.bearingMm,
    input.slabMm,
    input.piers,
  ]);
}

function normalize(fields: readonly unknown[]): NativeBridgeDemand | undefined {
  const base = normalizeNativeDemand(fields.slice(0, 7));
  if (!base || fields.length !== 11) return;
  const [clearance, bearing, slab, piers] = fields.slice(7);
  const metric = (n: unknown, low: number, high: number): n is number =>
    typeof n === "number" && Number.isSafeInteger(n) && n % 125 === 0 && n >= low && n <= high;
  if (
    !metric(clearance, 125, 6000) ||
    !metric(bearing, 250, 1500) ||
    !metric(slab, 250, 1000) ||
    typeof piers !== "number" ||
    !Number.isSafeInteger(piers) ||
    piers < 0 ||
    piers > 12
  )
    return;
  return { ...base, clearanceMm: clearance, bearingMm: bearing, slabMm: slab, piers };
}

export function readBridgeDemand(ir: GenerationIR) {
  const fields = readNativeRouteFields(ir, routeBridge);
  return fields && normalize(fields);
}

/** Cold archives can provide scalar choices, never a shape or an observation. */
export function readBridgeReceipt(record: Record<string, unknown>) {
  const fields = nativeTerminalReceiptFields(record);
  return (
    fields &&
    normalize([...fields, record.clearanceMm, record.bearingMm, record.slabMm, record.piers])
  );
}
