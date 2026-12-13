import { canonicalJson } from "@scenurgy/contracts";
import { siteFrame, type SiteInstallation } from "@scenurgy/settlement-pack/specialists";
import { WorldFault, type WorldJournal } from "@scenurgy/world";
import { readRegionalReservation } from "../regional-reservations";
import { routeConnect } from "../transport/native-connect-contract";
import { reopenCompanionRoot } from "./companion-read";
import type { RegionalBearingServices } from "./regional-bearing";
import { houseRole } from "./regional-lot-binding";
import { restoreRegionalRaisedPair } from "./regional-pair";
import {
  hasRegionalSequence,
  parseRegionalPrior,
  type RegionalPriorHandoff,
} from "./regional-sequence-contract";
import { takeRegionalPrior } from "./regional-sequence-history";

function retainedPrior(value: unknown) {
  return value && typeof value === "object" && "sequentialPrior" in value
    ? parseRegionalPrior(value.sequentialPrior)
    : undefined;
}

/** Rebuild both real native pairs on the short two-region sequence. This is
 * an archived receiver only: no Player registration, claim or writer is supplied. */
export async function restoreSequentialRegions(
  journal: WorldJournal,
  kit: SiteInstallation,
  services: RegionalBearingServices,
  signal: AbortSignal,
) {
  const snapshot = journal.snapshot(),
    { head, view } = snapshot;
  const current = () => !signal.aborted && journal.head() === head && journal.read() === view;
  signal.throwIfAborted();
  if (
    !hasRegionalSequence(kit.metadata) ||
    head.catalog !== kit.metadata.lock ||
    head.revision !== 5 ||
    head.commandCursor > 16
  )
    return;
  const root = head.parent ? reopenCompanionRoot(journal) : journal;
  if (!root) return;
  const terminal = root.batchAtRevision(5);
  if (!terminal) return;
  const road = terminal.outcome.bindings[routeConnect.role],
    house = terminal.outcome.bindings[houseRole];
  if (
    !road ||
    !house ||
    road === house ||
    root.birthBatch(road) !== terminal ||
    root.birthBatch(house) !== terminal
  )
    return;
  const receipt = root.receipt(terminal.outcome.commandId);
  if (
    !receipt ||
    receipt.kind !== "Committed" ||
    !receipt.admission ||
    receipt.firstSequence !== terminal.firstSequence ||
    canonicalJson(receipt.outcome) !== canonicalJson(terminal.outcome)
  )
    return;
  const use = view.reservationUse(house);
  if (!use || view.reservationUse(road)?.obligation !== use.obligation) return;
  const saved = await readRegionalReservation(root, use.obligation, kit.metadata);
  if (!current() || !saved) return;
  const previous = retainedPrior(saved.proof);
  if (
    !previous ||
    previous.hold === use.obligation ||
    new Set([previous.road, previous.house, house, road]).size !== 4
  )
    return;
  let seen;
  try {
    seen = view.occupancy(siteFrame, 100);
  } catch (error) {
    if (error instanceof WorldFault && error.code === "BudgetExceeded") return;
    throw error;
  }
  const before = root.snapshot();
  const handoff: { prior?: RegionalPriorHandoff } = {};
  const second = await restoreRegionalRaisedPair(root, kit, house, services, signal, (prior) => {
    handoff.prior = prior;
  });
  if (!second || !current() || !handoff.prior) return;
  const prior = takeRegionalPrior(root, kit, before, previous, handoff.prior);
  // Both uses of the prior are inside this one receiver, at the same sealed
  // root/read lease. No data is made available to another view or attempt.
  if (!prior?.native || !current()) return;
  const first = prior.native.pair;
  const originalGround = prior.native.roster.carrier;
  const owners = new Set([originalGround, previous.road, previous.house, road, house]);
  const claims = [...first.display.claims, ...second.display.claims];
  if (
    second.witness.owner !== originalGround ||
    seen.assets.length !== owners.size ||
    seen.assets.some(({ owner }) => !owners.has(owner)) ||
    canonicalJson([...seen.reservations].sort((a, b) => a.id.localeCompare(b.id))) !==
      canonicalJson(claims.sort((a, b) => a.id.localeCompare(b.id)))
  )
    return;
  return { first, second, originalGround, current };
}
