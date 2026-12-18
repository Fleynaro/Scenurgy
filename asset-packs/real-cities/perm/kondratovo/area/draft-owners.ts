import { northCentralDraftLoads } from "../chunks/north-central-draft-loaders";
import { northwestRoughOwners } from "../stream/rough-nw";
import { northeastLoads } from "../rough-ne";
import { swDraftOwners } from "../chunks/15-21490-9903/draft-sw";
import { southCentralDraftLoads } from "../chunks/15-21490-9903/drafts-south-central";
import { southeastDraftLoads } from "../chunks/15-21491-9903/southeast-first-pass/loads";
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
addLazy(northeastLoads);
addLazy(southeastDraftLoads);
addLazy(southCentralDraftLoads);
for (const [id, load] of Object.entries(northwestRoughOwners)) {
  if (owners.has(id)) throw new Error("Duplicate Kondratovo sector owner: " + id);
  owners.set(id, {load: async () => (await load()).place});
}
for (const [id, draw] of Object.entries(swDraftOwners)) {
  if (owners.has(id)) throw new Error("Duplicate Kondratovo sector owner: " + id);
  owners.set(id, {draw});
}
export const draftOwners: ReadonlyMap<string, DraftOwner> = owners;
