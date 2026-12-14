import {
  ContractFault,
  freezeData,
  parseDurableId,
  parseSymbol,
  type Catalog,
  type DurableId,
} from "@scenurgy/contracts";
import type { SiteProviderPack } from "@scenurgy/settlement-pack/specialists";

/** A separate host pin; this provides no new wire command or default granting policy. */
export const regionalSequencePack: SiteProviderPack = freezeData({
  namespace: "regionhistory",
  version: "1.0.0",
  recipes: [],
  symbols: [
    {
      id: parseSymbol("regionhistory:RetainedRaisedPair", ""),
      kind: "value",
      label: "Independently authenticated prior regional co-birth",
    },
  ],
});

export const regionalSequenceCatalog =
  "359a3040c839c3000417c703290cba953843ba10f9b2a48d972c83b34b287c57";

export function hasRegionalSequence(catalog: Catalog) {
  return (
    catalog.lock === regionalSequenceCatalog &&
    catalog.packPin(regionalSequencePack.namespace)?.digest ===
      "9d5e36af253450d31ba9e9fedead69682f830eabf01f7df57b8aeddfa4a6dd67"
  );
}

/** Opaque per-call label. Absent from the World proof and all saved bytes. */
export interface RegionalPriorHandoff {
  readonly kind: "RegionalPriorHandoff";
}
export type ReceiveVerifiedRegionalPrior = (handoff: RegionalPriorHandoff) => void;

export const regionalPriorEdition = "site:raised-sequence-prior/v1";
export interface RegionalPrior {
  readonly edition: typeof regionalPriorEdition;
  readonly birthRevision: number;
  readonly hold: DurableId;
  readonly road: DurableId;
  readonly house: DurableId;
  readonly witness: string;
}

/** Decode exact prior-link data without accepting extra fields or a buffer. */
export function parseRegionalPrior(raw: unknown): RegionalPrior | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw) || Object.keys(raw).length !== 6)
    return;
  const r = raw as Readonly<Record<string, unknown>>;
  if (
    r.edition !== regionalPriorEdition ||
    r.birthRevision !== 3 ||
    typeof r.witness !== "string" ||
    !/^[a-f0-9]{64}$/u.test(r.witness)
  )
    return;
  try {
    const hold = parseDurableId(r.hold, "/prior/hold"),
      road = parseDurableId(r.road, "/prior/road"),
      house = parseDurableId(r.house, "/prior/house");
    if (new Set([hold, road, house]).size !== 3) return;
    return freezeData({
      edition: regionalPriorEdition,
      birthRevision: r.birthRevision,
      hold,
      road,
      house,
      witness: r.witness,
    });
  } catch (error) {
    if (!(error instanceof ContractFault)) throw error;
    return;
  }
}
