import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import { reopenCompanionRoot, type SiteCompanionReader } from "./companion-read";
import { regionalRaisedPairCompanions } from "./regional-companion-mesh";
import { restoreRegionalRaisedPair } from "./regional-pair";
import { readScopedRegionalLedger } from "./regional-release-ledger";
import { hasScopedRepeatWrite } from "./regional-window-write-contract";

/** The exact repeated edition can display a complete native archive, not
 * resume its author. Demand cannot substitute an owner's earlier recipe or
 * publish a hold as a road. The paired census is bounded by this edition. */
export const readRepeatedRegionCompanions: SiteCompanionReader = async (
  journal,
  kit,
  signal,
  options,
) => {
  if (!hasScopedRepeatWrite(kit.metadata) || !options.services) return;
  const snap = journal.snapshot();
  const current = () =>
    !signal.aborted && journal.head() === snap.head && journal.read() === snap.view;
  const original = reopenCompanionRoot(journal);
  if (!original || !current()) return;
  const ledger = await readScopedRegionalLedger(original, kit, signal);
  if (
    ledger.kind !== "Counted" ||
    !current() ||
    ledger.entries.length === 0 ||
    ledger.entries.length > 2
  )
    return;
  const [first, second] = ledger.entries;
  if (first?.kind !== "Built" || (second && second.kind !== "Built")) return;
  const born = original.birthBatch(first.road);
  if (!born) return;
  const earlier = second && original.readPublicationBoundary(born, "after", 16);
  if (second && !earlier) return;
  const a = await restoreRegionalRaisedPair(
    earlier ? earlier.source : original,
    kit,
    first.dwelling,
    options.services,
    signal,
  );
  const af = a && regionalRaisedPairCompanions(a);
  if (!a || !af || !current() || a.asset.owner !== first.road || a.used.obligation !== first.hold)
    return;
  const b =
    second &&
    (await restoreRegionalRaisedPair(original, kit, second.dwelling, options.services, signal));
  const bf = b && regionalRaisedPairCompanions(b);
  if (
    !current() ||
    (second &&
      (!b ||
        !bf ||
        b.asset.owner !== second.road ||
        b.used.obligation !== second.hold ||
        b.witness.owner !== a.witness.owner))
  )
    return;
  const site = await restoreSite(original, undefined, kit, options.course, options.readback);
  if (!current()) return;
  // Ordinary openVerifiedCompanion independently compares the *current*
  // complete occupancy, all exact reservations and total native bytes.
  return {
    site,
    source: a.witness.owner,
    members: [...af, ...(bf ?? [])],
    holds: [...a.display.claims, ...(b?.display.claims ?? [])],
    current,
  };
};
