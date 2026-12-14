import { canonicalJson, freezeData } from "@scenurgy/contracts";
import type { GenerationSnapshot } from "@scenurgy/generation";
import type { SiteInstallation } from "@scenurgy/settlement-pack/specialists";
import { WorldFault, WorldJournal, type WorldHistoryReader } from "@scenurgy/world";
import type { RegionalScopedResident } from "../settlement-hold";
import type { RegionalBearingServices } from "./regional-bearing";
import { readSingleRegionalPair } from "./regional-pair-occupancy";
import {
  hasRegionalSequence,
  regionalPriorEdition,
  type RegionalPrior,
  type RegionalPriorHandoff,
} from "./regional-sequence-contract";

const shortHistory = 16;

type CheckedPair = Extract<
  Awaited<ReturnType<typeof readSingleRegionalPair>>,
  { kind: "Measured" }
>;
export function priorLinkFromPair(roster: CheckedPair["roster"]): RegionalPrior {
  return freezeData({
    edition: regionalPriorEdition,
    birthRevision: roster.birthRevision,
    hold: roster.hold,
    road: roster.road.owner,
    house: roster.house.owner,
    witness: roster.witness,
  });
}

/** Select a genuine historical verified prefix by the exact existing terminal
 * receipt's two cursors. This private journal is a read receiver, never an
 * alternate writer or a checkpoint with unrelated current residents omitted. */
function reopenBirth(root: WorldHistoryReader, prior: RegionalPrior) {
  const head = root.head();
  if (
    head.parent ||
    head.revision < prior.birthRevision ||
    head.revision > shortHistory ||
    head.commandCursor > shortHistory
  )
    return;
  const born = root.batchAtRevision(prior.birthRevision);
  if (!born || root.birthBatch(prior.road) !== born || root.birthBatch(prior.house) !== born)
    return;
  const terminal = root.receipt(born.outcome.commandId);
  if (
    terminal?.kind !== "Committed" ||
    !terminal.admission ||
    terminal.firstSequence !== born.firstSequence ||
    canonicalJson(terminal.outcome) !== canonicalJson(born.outcome)
  )
    return;
  const batches = root
    .batches(undefined, shortHistory)
    .filter(({ revision }) => revision <= born.revision);
  const receipts = root.commandReceipts(undefined, shortHistory).slice(0, terminal.cursor);
  if (
    batches.length !== born.revision ||
    receipts.length !== terminal.cursor ||
    batches.at(-1) !== born ||
    receipts.at(-1) !== terminal ||
    [...batches, ...receipts].some(
      (row) =>
        row.world !== head.world || row.timeline !== head.timeline || row.catalog !== head.catalog,
    )
  )
    return;
  const genesis = {
    world: head.world,
    timeline: head.timeline,
    seed: head.seed,
    catalog: head.catalog,
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
  };
  try {
    return WorldJournal.recover(genesis, {
      head: {
        ...genesis,
        writerEpoch: terminal.writerEpoch,
        revision: born.revision,
        nextSequence: born.nextSequence,
        commandCursor: terminal.cursor,
      },
      batches,
      receipts,
    });
  } catch (error) {
    if (!(error instanceof WorldFault)) throw error;
    return;
  }
}

export interface ReverifiedRegionalPrior {
  readonly link: RegionalPrior;
  readonly residents: readonly RegionalScopedResident[];
  readonly native?: CheckedPair;
}
const issued = new WeakMap<
  ReverifiedRegionalPrior,
  {
    readonly root: WorldHistoryReader;
    readonly kit: SiteInstallation;
    readonly before: GenerationSnapshot;
    current(): boolean;
  }
>();

/** Reverify the actual archived F11 bodies and compare their retained exact
 * bindings, all owned claims and consumed ranges against this live snapshot.
 * Only the returned sealed witness can enroll them in a wider census. */
export async function verifyRegionalPrior(
  root: WorldHistoryReader,
  kit: SiteInstallation,
  before: GenerationSnapshot,
  prior: RegionalPrior,
  services: RegionalBearingServices,
  signal: AbortSignal,
  includeNative = false,
): Promise<ReverifiedRegionalPrior | undefined> {
  const { head, view } = before;
  const current = () => !signal.aborted && root.head() === head && root.read() === view;
  signal.throwIfAborted();
  if (!current() || !hasRegionalSequence(kit.metadata) || head.catalog !== kit.metadata.lock)
    return;
  const history = reopenBirth(root, prior);
  if (!history) return;
  const read = await readSingleRegionalPair(history, kit, services, signal);
  if (
    read.kind !== "Measured" ||
    !current() ||
    !read.current() ||
    canonicalJson(priorLinkFromPair(read.roster)) !== canonicalJson(prior)
  )
    return;
  const recipe = view.asset(read.roster.carrier),
    oldGround = history.read().asset(read.roster.carrier);
  const r = view.asset(prior.road),
    h = view.asset(prior.house);
  const { pair } = read;
  if (
    !recipe ||
    !oldGround ||
    canonicalJson(recipe) !== canonicalJson(oldGround) ||
    !r ||
    !h ||
    canonicalJson(r) !== canonicalJson(pair.asset) ||
    canonicalJson(h) !== canonicalJson(pair.dwelling.asset) ||
    view.entity(r.owner)?.status !== "live" ||
    view.entity(h.owner)?.status !== "live" ||
    canonicalJson(view.reservationUse(r.owner) ?? null) !== canonicalJson(pair.used) ||
    canonicalJson(view.reservationUse(h.owner) ?? null) !== canonicalJson(pair.dwelling.used) ||
    pair.display.claims.some(
      (claim) => canonicalJson(view.reservation(claim.id) ?? null) !== canonicalJson(claim),
    )
  )
    return;
  const proof = Object.freeze({
    link: prior,
    ...(includeNative && { native: read }),
    residents: Object.freeze([
      Object.freeze({ asset: r, hold: prior.hold }),
      Object.freeze({ asset: h, hold: prior.hold }),
    ]),
  });
  issued.set(proof, { root, kit, before, current });
  return proof;
}

export function priorResidents(
  root: WorldHistoryReader,
  kit: SiteInstallation,
  before: GenerationSnapshot,
  proof: ReverifiedRegionalPrior,
) {
  const known = issued.get(proof);
  return known?.root === root &&
    known.kit === kit &&
    known.current() &&
    known.before.head === before.head &&
    known.before.view === before.view
    ? proof.residents
    : undefined;
}

const priorHandoffs = new WeakMap<RegionalPriorHandoff, ReverifiedRegionalPrior>();

/** Preserve this one completed native passage through the in-progress
 * cold reader. The handle contains no native payload or new authority. */
export function carryRegionalPrior(
  proof: ReverifiedRegionalPrior,
): RegionalPriorHandoff | undefined {
  if (!proof.native || !issued.get(proof)?.current()) return;
  const handoff = Object.freeze({ kind: "RegionalPriorHandoff" } as const);
  priorHandoffs.set(handoff, proof);
  return handoff;
}

/** One-time consumption. It cannot reauthorize another view, receiver,
 * hold or epoch, even if both the coordinates and snapshot bytes match. */
export function takeRegionalPrior(
  root: WorldHistoryReader,
  kit: SiteInstallation,
  before: GenerationSnapshot,
  prior: RegionalPrior,
  handoff: RegionalPriorHandoff,
): ReverifiedRegionalPrior | undefined {
  const proof = priorHandoffs.get(handoff);
  priorHandoffs.delete(handoff);
  return proof?.native &&
    canonicalJson(proof.link) === canonicalJson(prior) &&
    priorResidents(root, kit, before, proof)
    ? proof
    : undefined;
}
