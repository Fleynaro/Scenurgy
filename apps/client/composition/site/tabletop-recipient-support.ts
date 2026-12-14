import {
  inspectSiteTabletopUse,
  restoreSiteTabletopUse,
  restoreTabletopAtBoundary,
  siteTabletopForReceiver,
} from "@scenurgy/settlement-pack/specialists";
import type { FloorRecipientSupport } from "./floor-recipient-support";

/** Reopen the exact measured existing tabletop and its installed material/use
 * policy. The live branch alone may issue the scoped lease. A replay must
 * present the child's authenticated before-publication boundary. A current
 * root preview measures without a lease or staged binding. */
export const readTabletopForRecipient: FloorRecipientSupport = async ({
  journal,
  source,
  live,
  boundary,
  site,
  kit,
  donor,
  recipient,
  scope,
  use,
  signal,
}) => {
  const top = siteTabletopForReceiver(site, kit, donor, recipient, scope);
  if (!top) return { kind: "Unresolved", reason: "Unsupported" };
  const demand = { ...top, ...use };
  if (live && source === journal) {
    const certified = await restoreSiteTabletopUse(journal, kit, demand, { signal });
    return certified.kind === "Witness"
      ? { kind: "Witness", demand, height: certified.value.scope.min[1], lease: certified.value }
      : certified;
  }
  if (live || (!boundary && source !== journal))
    return { kind: "Unresolved", reason: "IncompleteContext" };
  const measured = boundary
    ? await restoreTabletopAtBoundary(journal, kit, boundary, "before", demand, { signal })
    : await inspectSiteTabletopUse(journal, kit, demand, { signal });
  return measured.kind === "Witness"
    ? { kind: "Witness", demand, height: measured.height }
    : measured;
};
