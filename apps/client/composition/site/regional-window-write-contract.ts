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

/** Separate compiled authoring edition; never installed by Standard or the
 * existing one-shot Player menu. The v3 typed source supplies its allowance. */
export const scopedRepeatWriteSitePack: SiteProviderPack = freezeData({
  ...scopedWindowWriteSitePack,
  version: "2.0.0",
  symbols: [
    {
      id: parseSymbol("windowwrite:CountedRaisedPairs", ""),
      kind: "value",
      label: "Explicit scoped pair publication within an authored repeat budget",
    },
  ],
});
export const scopedRepeatWriteCatalog =
  "5e660a1b771fa1f94831f4876d6baeeed06231ad6e21efd5ccce8e185e8de4e5";
export const hasScopedRepeatWrite = (kit: Catalog) =>
  kit.lock === scopedRepeatWriteCatalog &&
  kit
    .packPin(scopedRepeatWriteSitePack.namespace)
    ?.version.startsWith(scopedRepeatWriteSitePack.version + "-") === true;
export const hasScopedReleaseWriter = (kit: Catalog) =>
  hasScopedWindowWrite(kit) || hasScopedRepeatWrite(kit);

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
/** One completely verified previous pair and its own immutable co-birth witness. */
export interface ScopedRepeatPrior {
  readonly hold: DurableId;
  readonly road: DurableId;
  readonly dwelling: DurableId;
  readonly roadBinding: string;
  readonly dwellingBinding: string;
  readonly witness: string;
}

/** The compiled Director quota and actual already-built debit. Absence of
 * prior only admits a truly unoccupied original source. */
export interface ScopedRepeatWitness {
  readonly allowance: string;
  readonly maxEdges: number;
  readonly prior?: ScopedRepeatPrior;
}
export interface ScopedWindowHoldWitness extends ScopedWindowReleaseIntent {
  readonly clause: string;
  readonly observation: string;
  /** Present only under the distinct repeated authoring lock. */
  readonly repeat?: ScopedRepeatWitness;
}
const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const hash = (s: unknown): s is string => typeof s === "string" && /^[a-f0-9]{64}$/u.test(s);
const positive = (v: unknown): v is number =>
  typeof v === "number" && Number.isSafeInteger(v) && v > 0;

/** Verify a compact audited predecessor without accepting supplied native arrays. */
function readRepeat(raw: unknown): ScopedRepeatWitness | undefined {
  if (
    !object(raw) ||
    typeof raw.allowance !== "string" ||
    !raw.allowance.length ||
    raw.allowance.length > 128 ||
    (raw.maxEdges !== 1 && raw.maxEdges !== 2)
  )
    return;
  if (raw.prior === undefined) return { allowance: raw.allowance, maxEdges: raw.maxEdges };
  if (
    !object(raw.prior) ||
    !hash(raw.prior.witness) ||
    !hash(raw.prior.roadBinding) ||
    !hash(raw.prior.dwellingBinding) ||
    raw.maxEdges !== 2
  )
    return;
  const hold = parseDurableId(raw.prior.hold, "/repeat/prior/hold"),
    road = parseDurableId(raw.prior.road, "/repeat/prior/road"),
    dwelling = parseDurableId(raw.prior.dwelling, "/repeat/prior/dwelling");
  if (new Set([hold, road, dwelling]).size !== 3) return;
  return {
    allowance: raw.allowance,
    maxEdges: raw.maxEdges,
    prior: {
      hold,
      road,
      dwelling,
      roadBinding: raw.prior.roadBinding,
      dwellingBinding: raw.prior.dwellingBinding,
      witness: raw.prior.witness,
    },
  };
}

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
    const repeat = raw.repeat === undefined ? undefined : readRepeat(raw.repeat);
    if (raw.repeat !== undefined && !repeat) return;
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
      ...(repeat && { repeat }),
    });
    return canonicalJson(witness) === canonicalJson(raw) ? witness : undefined;
  } catch (error) {
    if (!(error instanceof ContractFault)) throw error;
    return;
  }
}
