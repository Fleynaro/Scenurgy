import {
  type GenerationUnresolved,
  type PlacedFloorDemand,
  type PlacedFloorUse,
  type PlacedFloorUseLease,
} from "@scenurgy/generation";
import {
  restoreSiteFloorClearance,
  restoreSiteFloorUse,
  siteFloorForReceiver,
  type SiteRecord,
  type SiteInstallation,
} from "@scenurgy/settlement-pack/specialists";
import type { AssetBinding, EventBatch, WorldHistoryReader, WorldJournal } from "@scenurgy/world";

export interface FloorRecipientSupportInput {
  /** Only a live attempt may issue a lease. Cold reports re-read the original publication. */
  readonly journal: WorldJournal;
  readonly source: WorldHistoryReader;
  readonly boundary?: EventBatch;
  readonly live: boolean;
  /** Checked original Site plan, with the exact retained donor and proposed consumer. */
  readonly site: Pick<SiteRecord, "plan" | "edges">;
  readonly kit: SiteInstallation;
  readonly donor: AssetBinding;
  readonly recipient: PlacedFloorDemand["recipient"];
  readonly scope: PlacedFloorDemand["scope"];
  /** Caller-authored closed body and independent standing/access volumes. */
  readonly use: PlacedFloorUse;
  readonly signal: AbortSignal;
}

/** Only the owning, installed surface reader can re-open a native bearing plane.
 * Live evidence must include a lease accepted by the existing independent F11
 * verifier. A historical read is deliberately not a way to issue one. */
export type FloorRecipientSupport = (input: FloorRecipientSupportInput) => Promise<
  | GenerationUnresolved
  | {
      readonly kind: "Witness";
      readonly demand: PlacedFloorDemand;
      readonly height: number;
      readonly lease?: PlacedFloorUseLease;
    }
>;

/** The original room-floor reader remains the default for exact earlier
 * deployments. A new donor class must link its own independent support read. */
export const readRoomFloorForRecipient: FloorRecipientSupport = async ({
  journal,
  source,
  live,
  site,
  kit,
  donor,
  recipient,
  scope,
  use,
  signal,
}) => {
  const floor = siteFloorForReceiver(site, kit, donor, recipient, scope);
  if (!floor) return { kind: "Unresolved", reason: "IncompleteContext" };

  const demand = { ...floor, ...use };
  if (live) {
    const certified = await restoreSiteFloorUse(journal, kit, demand, { signal });
    return certified.kind === "Witness"
      ? { kind: "Witness", demand, height: certified.value.scope.min[1], lease: certified.value }
      : certified;
  }
  const measured = await restoreSiteFloorClearance(
    source,
    kit,
    { ...demand, clearances: [use.body, ...use.keepClear] },
    { signal },
  );
  return measured.kind === "Witness"
    ? { kind: "Witness", demand, height: measured.height }
    : measured;
};
