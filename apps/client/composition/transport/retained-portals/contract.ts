import { freezeData, parseDurableId, parseLocalId, parseSymbol } from "@scenurgy/contracts";
import type { DurableId, GenerationIR } from "@scenurgy/contracts";
import type { SiteProviderPack } from "@scenurgy/settlement-pack/specialists";
import type { WorldHead } from "@scenurgy/world";
import { nativeRouteDraft, readNativeRouteFields } from "../native-connect-contract";
import {
  overpassParameters,
  readOverpassParameters,
  readOverpassReceipt,
  type NativeOverpassDemand,
} from "../native-overpass-contract";

const namespace = "routeportals";
const sym = (name: string) => parseSymbol(namespace + ":" + name, "");
const scalar = { kind: "number" } as const;

/** Separate route owners in one exact opt-in setting, not new authority for old overpasses. */
export const nativePortal = freezeData({
  namespace,
  role: parseLocalId("deck", ""),
  operation: sym("stage"),
  type: sym("Deck"),
  provider: sym("build.supported-deck"),
  material: sym("concrete"),
  finish: sym("finish"),
  static: sym("immobile"),
});

/** Reuse the measured crossing stock; the contribution bolts no portal
 * vocabulary or additional writer onto archival / default Standard locks. */
export const nativePortalPack: SiteProviderPack = freezeData({
  namespace,
  version: "1.0.0",
  recipes: [],
  externalStock: [
    {
      provider: nativePortal.provider,
      output: nativePortal.type,
      version: "separate-retained-deck/1",
    },
  ],
  symbols: [
    {
      id: nativePortal.type,
      kind: "type",
      label: "Independent retained Routes deck with surveyed ends",
    },
    {
      id: nativePortal.provider,
      kind: "provider",
      label: "Supported native Routes deck for staged portals",
      outputs: [nativePortal.type],
    },
    {
      id: nativePortal.operation,
      kind: "operation",
      label: "Stage one independently supported native deck with free terminal cuts",
      signature: { args: Array.from({ length: 11 }, () => scalar), result: { kind: "boolean" } },
    },
    ...[nativePortal.material, nativePortal.finish, nativePortal.static].map((id) => ({
      id,
      kind: "value" as const,
      label: id,
    })),
  ],
  usage: {
    [nativePortal.operation]:
      "Reviewed only: site station X,Z and lower axis (0=X, 1=Z); lower width, headroom and half-reach then upper width, headroom, span, rise above dry bed, and slab depth (all in mm). Two distinct retained decks allowed, each physically independent. This operation does not connect them.",
  },
});

/** @param head - Root before this append. @param command - Fresh command ID.
 * @param demand - The existing measured two-height profile.
 * @returns An ordinary portable World.Generate draft, not a mutation grant. */
export const stageNativePortalDraft = (
  head: WorldHead,
  command: DurableId,
  demand: NativeOverpassDemand,
) => nativeRouteDraft(head, command, nativePortal, overpassParameters(demand));

/** @param ir - Admitted same-edition intent. @returns A strict stage profile only:
 * revision 1 or 2 admits this extension; the archival one-append rule is unchanged. */
export function readNativePortalDemand(ir: GenerationIR) {
  const revision = ir.expectedRevision;
  if (revision !== 1 && revision !== 2) return;
  const operands = readNativeRouteFields(ir, nativePortal, revision);
  return operands && readOverpassParameters(operands);
}

export const readNativePortalReceipt = readOverpassReceipt;

/** @param hash - Canonical admitted World.Generate identity. @returns Its distinct owner. */
export const nativePortalOwner = (hash: string) =>
  parseDurableId(nativePortal.namespace + ":" + hash, "");
