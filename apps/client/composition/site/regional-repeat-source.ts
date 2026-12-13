import {
  regionalSettlementCapability,
  siteDiscoveryPartition,
} from "@scenurgy/settlement-pack/regional-discovery";
import { siteFrame, type SiteInstallation } from "@scenurgy/settlement-pack/specialists";
import type { WorldJournal } from "@scenurgy/world";
import { readRegionalSettlementSource } from "../settlement-hold";
import { reopenCompanionRoot } from "./companion-read";
import { regionalContinuationCatalog } from "./regional-continuation.edition";
import { readSingleRegionalPair } from "./regional-pair-occupancy";
import { hasRegionalSequence } from "./regional-sequence-contract";
import type { RegionalSelectionPolicy, RegionalSelectionServices } from "./regional-selection";

const incomplete = { kind: "Unresolved", reason: "IncompleteContext" } as const;
const stale = { kind: "Unresolved", reason: "Stale" } as const;
const unsupported = { kind: "Unresolved", reason: "Unsupported" } as const;

/** A bounded read of a World with precisely one known born pair. Unknown
 * residents or a non-current head cannot become vacancy. No buffers from
 * the first pair are kept while measuring the second proposed region. */
export async function repeatRegionalGround(
  journal: WorldJournal,
  kit: SiteInstallation,
  services: RegionalSelectionServices,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const snap = journal.snapshot(),
    { head, view } = snap;
  const current = () => !signal.aborted && journal.head() === head && journal.read() === view;
  if (
    kit.metadata.lock !== head.catalog ||
    (head.catalog !== regionalContinuationCatalog && !hasRegionalSequence(kit.metadata))
  )
    return unsupported;
  const reader = head.parent ? reopenCompanionRoot(journal) : journal;
  if (!reader) return incomplete;
  const measured = await readSingleRegionalPair(reader, kit, services, signal);
  if (!current()) return stale;
  if (measured.kind !== "Measured") return measured;
  const { pair, roster } = measured;
  const before = reader.snapshot(),
    road = before.view.asset(pair.asset.owner),
    house = before.view.asset(pair.dwelling.asset.owner);
  if (!road || !house) return incomplete;
  const loan = await readRegionalSettlementSource(reader, kit, before, signal, {
    scoped: [
      { asset: road, hold: pair.used.obligation },
      { asset: house, hold: pair.dwelling.used.obligation },
    ],
  });
  if (!current() || !measured.current()) return stale;
  if (loan.kind !== "Source") return loan;
  // The initial, retained Director source is the only author of the scope.
  // The current regional coordinate or a prior house does not extend it.
  const { continuation } = loan;
  if (!continuation || "kind" in continuation || !continuation.retaining) return unsupported;
  const policy: RegionalSelectionPolicy = {
    demand: { ...continuation.demand, style: loan.request.style },
    pavementWidthMm: continuation.pavementWidthMm,
    retaining: continuation.retaining,
    discovery: {
      world: head.world,
      frame: siteFrame,
      catalog: head.catalog,
      seed: head.seed,
      partition: siteDiscoveryPartition,
      capability: regionalSettlementCapability,
      mode: "discover",
      regions: continuation.regions,
      blocked: [],
      maxSamples: 1024,
      maxPages: 4,
      maxBytes: 3 * 1024 * 1024,
    },
  };
  return { kind: "Measured" as const, source: loan, current, policy, roster };
}
