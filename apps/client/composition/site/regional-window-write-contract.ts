import {
  canonicalJson,
  ContractFault,
  freezeData,
  parseDurableId,
  parseSymbol,
  parseWorldSeed,
  type Catalog,
  type DurableId,
} from "@scenurgy/contracts";
import type { SiteProviderPack } from "@scenurgy/settlement-pack/specialists";
import type { WorldHead } from "@scenurgy/world";

export const scopedWindowReleaseEdition = "site:scoped-window-release/v1";
/** Additive inactive edition marker. The application still requires external
 * explicit writer authorization, a live hold, and the same independent F11. */
export const scopedWindowWriteSitePack: SiteProviderPack = freezeData({
  namespace: "windowwrite",
  version: "1.0.0",
  recipes: [],
  symbols: [
    {
      id: parseSymbol("windowwrite:ScopedRaisedPair", ""),
      kind: "value",
      label: "A Director-authorized one-shot native region pair from a scoped window",
    },
  ],
});
export const scopedWindowWriteCatalog =
  "f25e27d4bc740e27a1ae639a0532e5209d802aff0486f6bf31e4ce3486be36c9";
export const hasScopedWindowWrite = (kit: Catalog) =>
  kit.lock === scopedWindowWriteCatalog &&
  kit
    .packPin(scopedWindowWriteSitePack.namespace)
    ?.version.startsWith(scopedWindowWriteSitePack.version + "-") === true;

export const windowWriteHead = ({
  world,
  timeline,
  catalog,
  seed,
  revision,
  writerEpoch,
  nextSequence,
  commandCursor,
}: WorldHead) => ({
  world,
  timeline,
  catalog,
  seed,
  revision,
  writerEpoch,
  nextSequence,
  commandCursor,
});

/** A separate explicit live Director action. The saved `continuation:region`
 * or a qualified view alone does not grant this. This profile can authorize
 * one exact edge and one raised pair under the active writer fence. */
export interface ScopedWindowReleaseIntent {
  readonly edition: typeof scopedWindowReleaseEdition;
  readonly source: ReturnType<typeof windowWriteHead>;
  readonly edge: string;
  readonly provider: string;
  readonly transverseStation: number;
  readonly command: DurableId;
}
export interface ScopedWindowHoldWitness extends ScopedWindowReleaseIntent {
  readonly clause: string;
  readonly observation: string;
}
const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const hash = (s: unknown): s is string => typeof s === "string" && /^[a-f0-9]{64}$/u.test(s);
const positive = (v: unknown): v is number =>
  typeof v === "number" && Number.isSafeInteger(v) && v > 0;

/** Read only the canonical archived effect witness, with no authority to
 * create a new live approval. Unexpected fields fail before scoped replay. */
export function readScopedWindowHoldWitness(raw: unknown): ScopedWindowHoldWitness | undefined {
  if (
    !object(raw) ||
    !object(raw.source) ||
    raw.edition !== scopedWindowReleaseEdition ||
    !hash(raw.edge) ||
    !hash(raw.observation) ||
    typeof raw.clause !== "string" ||
    raw.clause.length > 128 ||
    typeof raw.transverseStation !== "number" ||
    !Number.isSafeInteger(raw.transverseStation)
  )
    return;
  const s = raw.source;
  if (
    !hash(s.catalog) ||
    !positive(s.revision) ||
    !positive(s.writerEpoch) ||
    !positive(s.nextSequence) ||
    !positive(s.commandCursor)
  )
    return;
  try {
    const witness = freezeData<ScopedWindowHoldWitness>({
      edition: scopedWindowReleaseEdition,
      source: {
        world: parseDurableId(s.world, "/source/world"),
        timeline: parseDurableId(s.timeline, "/source/timeline"),
        seed: parseWorldSeed(s.seed),
        catalog: s.catalog,
        revision: s.revision,
        writerEpoch: s.writerEpoch,
        nextSequence: s.nextSequence,
        commandCursor: s.commandCursor,
      },
      edge: raw.edge,
      provider: parseSymbol(raw.provider, "/provider"),
      transverseStation: raw.transverseStation || 0,
      command: parseDurableId(raw.command, "/command"),
      clause: raw.clause,
      observation: raw.observation,
    });
    return canonicalJson(witness) === canonicalJson(raw) ? witness : undefined;
  } catch (error) {
    if (!(error instanceof ContractFault)) throw error;
    return;
  }
}
