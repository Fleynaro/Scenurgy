import type { siteLayoutCapability } from "@scenurgy/settlement-pack/specialists";
import type { Telemetry, TraceCarrier } from "@scenurgy/telemetry";
import type { WorldJournal } from "@scenurgy/world";
import type { ComputePool } from "../../compute/compute-pool";
import { shiftedHomesCatalog } from "./shifted-homes.edition";
import { bendSettlementCatalog } from "./bend-settlement.edition";
import { plazaTargetCatalog } from "./plaza-target.edition";
import { poweredCoolingCatalog } from "./powered-cooling.edition";
import { urbanLinkCatalog, urbanContactCatalog } from "./urban-seam.edition";
import { residentRoomsCatalog } from "./resident-rooms.edition";
import { rockLedgeCatalog } from "./rock-ledge.edition";
import { rootedHabitatCatalog } from "./rooted-habitat.edition";
import { thicketTrailCatalog } from "./thicket-trail.edition";
import { metricRiftCatalog } from "./metric-rift.edition";
import { walkApproachCatalog } from "./walk-approach.edition";
import { nativeLoungeCatalog } from "./native-lounge.edition";
import { fittedContactCatalog } from "./fitted-contact.edition";
import { urbanFootprintCatalog } from "./urban-footprint.edition";

type SitePorts = Pick<
  NonNullable<Parameters<typeof siteLayoutCapability>[2]>,
  "course" | "walkApproach"
>;

/** An open Player already owns a bounded shared compute loan and trace.
 * The aggregate delivery can borrow the same pool only during its read. */
export interface ImportedSiteSession {
  readonly pool: () => Pick<ComputePool, "submitDeferred">;
  readonly telemetry: Telemetry;
  readonly trace: TraceCarrier;
}

interface ImportedSiteSketch {
  readonly catalog: string;
  /** An initial-only verification phase can require an explicit wire fence. */
  readonly expectedRevision?: 0;
  readonly ports?: (current: () => boolean, session?: ImportedSiteSession) => Promise<SitePorts>;
}

/** Explicit grants for the ordinary imported-sketch author and aggregate
 * Site writer. Each digest also needs its own independently verified reader.
 * Do not infer authority from the reader table: some entries are read-only
 * or require their own measured session. The original sampled-rooms grant
 * remains separately deployed, as do Standard and every menu tool. */
export const importedSiteSketches: readonly ImportedSiteSketch[] = Object.freeze([
  Object.freeze({ catalog: rootedHabitatCatalog }),
  Object.freeze({ catalog: thicketTrailCatalog }),
  Object.freeze({ catalog: metricRiftCatalog }),
  Object.freeze({ catalog: residentRoomsCatalog }),
  Object.freeze({ catalog: rockLedgeCatalog }),
  Object.freeze({ catalog: plazaTargetCatalog }),
  Object.freeze({ catalog: urbanLinkCatalog }),
  Object.freeze({ catalog: urbanContactCatalog }),
  Object.freeze({ catalog: poweredCoolingCatalog, expectedRevision: 0 }),
  Object.freeze({
    catalog: walkApproachCatalog,
    expectedRevision: 0,
    async ports(current: () => boolean, session?: ImportedSiteSession) {
      const { walkApproachPort } = await import("./walk-approach.port");
      return { walkApproach: walkApproachPort(current, session) };
    },
  }),
  Object.freeze({ catalog: shiftedHomesCatalog }),
  Object.freeze({ catalog: bendSettlementCatalog }),
  Object.freeze({ catalog: nativeLoungeCatalog }),
  Object.freeze({ catalog: fittedContactCatalog, expectedRevision: 0 }),
  Object.freeze({ catalog: urbanFootprintCatalog, expectedRevision: 0 }),
]);

/** @param catalog - A checked-in exact digest, not a capability name supplied by a file. */
export const importedSiteSketch = (catalog: string) =>
  importedSiteSketches.find((entry) => entry.catalog === catalog);

/** @param entry - Trusted link, not a portable draft or World storage record.
 * @param journal - The actual receiving World; do not retarget an issued read
 * after a change of timeline, amount of authority, placement or receipt cursor.
 * @param session - If present, borrow the Player's existing compute admission.
 * @returns Optional measurement ports, not an independent grant or writer. */
export async function bindImportedSitePorts(
  entry: ImportedSiteSketch | undefined,
  journal: WorldJournal,
  session?: ImportedSiteSession,
) {
  if (!entry?.ports) return;
  const { head, view } = journal.snapshot();
  if (head.catalog !== entry.catalog) throw Error("Foreign imported Site recipient");
  return entry.ports(() => journal.head() === head && journal.read() === view, session);
}
