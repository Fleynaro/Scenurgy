import { fitWorkroom } from "@scenurgy/buildings-pack/workroom-fit-out";
import { furnitureSiteV1 } from "@scenurgy/furniture-pack/site-stock";
import { partitions } from "@scenurgy/levels-pack/fit-out";
import { workroomRooms } from "@scenurgy/levels-pack/workroom-site-stock";
import {
  installSiteProviders,
  retainedSourceSiteCore,
  type SiteProviderPack,
} from "@scenurgy/settlement-pack/specialists";
import {
  linkWorkroomSemantics,
  workroomSitePack,
} from "@scenurgy/settlement-pack/specialists/workroom";

/** The explicit edition imports this one link graph. Shared Site/provider
 * dependencies initialize in one module graph rather than racing independent
 * first loads of the same reciprocal pack imports.
 * @param additional - Optional independently owned links for a distinct pinned edition. */
export async function assembleWorkroomSite(additional: readonly SiteProviderPack[] = []) {
  const core = retainedSourceSiteCore;
  const roots = await installSiteProviders([workroomSitePack], [], core);
  const contract = roots.metadata.packPin(workroomSitePack.namespace);
  if (!contract) throw Error("Workroom contract unavailable");
  return installSiteProviders(
    [
      workroomSitePack,
      fitWorkroom(partitions, contract),
      workroomRooms(contract),
      furnitureSiteV1,
      ...additional,
    ],
    await linkWorkroomSemantics(roots.pin, contract),
    core,
  );
}
