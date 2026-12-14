import { canonicalJson, freezeData } from "@scenurgy/contracts";
import { siteRoot } from "@scenurgy/settlement-pack";
import { siteFrame, type SiteInstallation } from "@scenurgy/settlement-pack/specialists";
import { WorldFault, type WorldJournal } from "@scenurgy/world";
import { routeConnect } from "../transport/native-connect-contract";
import type { RegionalBearingServices } from "./regional-bearing";
import { houseRole } from "./regional-lot-binding";
import { restoreRegionalRaisedPair } from "./regional-pair";
import { retainedRegionalPairEdition } from "./regional-pair-profile";

const incomplete = { kind: "Unresolved", reason: "IncompleteContext" } as const;
const stale = { kind: "Unresolved", reason: "Stale" } as const;

/** A one-pair evidence roster, not an unbounded proof of spatial vacancy.
 * Changing the roster scheme or admitting another historic stock kind needs
 * a distinct reader, not reinterpretation of previous native witnesses. */
export const regionalRaisedOccupancyEdition = "site:raised-pair-occupancy/v1";

/** Reopen one exact prior F11 co-birth under the same read-only linked stock.
 * @param root - Exact root journal, or the normal authenticated parent's detached borrow.
 * @param kit - Pinned installation. @param services - Existing bounded page CPU loan.
 * @param signal - Common read lifetime.
 * @returns The two verified native residents and their historically held frame.
 * Ground and other complete reservation observations are separate contracts. */
export async function readSingleRegionalPair(
  root: WorldJournal,
  kit: SiteInstallation,
  services: RegionalBearingServices,
  signal: AbortSignal,
) {
  const snap = root.snapshot(),
    { head, view } = snap;
  const current = () => !signal.aborted && root.head() === head && root.read() === view;
  signal.throwIfAborted();
  if (
    head.parent ||
    head.catalog !== kit.metadata.lock ||
    head.revision > 16 ||
    head.commandCursor > 16
  )
    return incomplete;
  const [carrier, extra] = view.byType(siteRoot, undefined, 2);
  if (!carrier || carrier.status !== "live" || extra) return incomplete;
  let assets;
  try {
    assets = view.occupancy(siteFrame, 100).assets;
  } catch (error) {
    if (error instanceof WorldFault && error.code === "BudgetExceeded") return incomplete;
    throw error;
  }
  // The cap is intentional: this proof can name one prior pair, never ignore
  // another body hidden behind an incomplete census. There is no map scan.
  const [a, b, other] = assets.filter(({ owner }) => owner !== carrier.id);
  const terrain = view.asset(carrier.id);
  if (assets.length !== 3 || !a || !b || other || !terrain) return incomplete;
  const born = root.birthBatch(a.owner);
  if (!born || root.birthBatch(b.owner) !== born) return incomplete;
  const roadId = born.outcome.bindings[routeConnect.role],
    houseId = born.outcome.bindings[houseRole],
    terminal = root.receipt(born.outcome.commandId);
  if (
    !roadId ||
    !houseId ||
    roadId === houseId ||
    ![a.owner, b.owner].includes(roadId) ||
    ![a.owner, b.owner].includes(houseId) ||
    !terminal ||
    terminal.kind !== "Committed" ||
    !terminal.admission ||
    terminal.firstSequence !== born.firstSequence ||
    terminal.catalog !== kit.metadata.lock ||
    canonicalJson(terminal.outcome) !== canonicalJson(born.outcome) ||
    !born.events.some(
      (event) =>
        event.kind === "Constraint.Append" &&
        event.constraint.owner === carrier.id &&
        event.constraint.data.edition === retainedRegionalPairEdition,
    )
  )
    return incomplete;
  const pair = await restoreRegionalRaisedPair(root, kit, houseId, services, signal);
  signal.throwIfAborted();
  if (!current()) return stale;
  if (
    !pair?.native.retaining ||
    !pair.levels ||
    pair.asset.owner !== roadId ||
    pair.dwelling.asset.owner !== houseId ||
    pair.witness.owner !== carrier.id ||
    pair.display.claims.some(
      (claim) => canonicalJson(view.reservation(claim.id) ?? null) !== canonicalJson(claim),
    )
  )
    return incomplete;
  const { output } = pair.witness.data;
  if (typeof output !== "string") return incomplete;
  const roster = freezeData({
    edition: regionalRaisedOccupancyEdition,
    carrier: terrain.owner,
    terrain: terrain.recipe.digest,
    witness: pair.witness.digest,
    output,
    birthRevision: born.revision,
    hold: pair.used.obligation,
    road: { owner: roadId, recipe: pair.asset.recipe.digest, use: pair.used.bounds },
    house: {
      owner: houseId,
      recipe: pair.dwelling.asset.recipe.digest,
      use: pair.dwelling.used.bounds,
    },
    pages: pair.display.pages.map(({ cell }) => cell),
  });
  return {
    kind: "Measured" as const,
    pair,
    levels: pair.levels,
    plate: pair.native.retaining.plate,
    roster,
    current,
  };
}
