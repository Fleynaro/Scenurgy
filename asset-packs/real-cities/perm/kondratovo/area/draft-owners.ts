import { northCentralDraftLoads } from "../chunks/north-central-draft-loaders";
import type { DraftOwner, DraftPlace } from "./draft-jobs";

/** Drafts never extend the reviewed registry. Duplicate sector ownership is a build error
 * rather than an order-sensitive overwrite. */
const owners = new Map<string, DraftOwner>();
function addLazy(loads: Readonly<Record<string, () => Promise<DraftPlace>>>) {
  for (const [id, load] of Object.entries(loads)) {
    if (owners.has(id)) throw new Error("Duplicate Kondratovo sector owner: " + id);
    owners.set(id, {load});
  }
}
addLazy(northCentralDraftLoads);
export const draftOwners: ReadonlyMap<string, DraftOwner> = owners;
