import { northCentralDraftLoads } from "../chunks/north-central-draft-loaders";
import { northwestRoughOwners } from "../stream/rough-nw";
import { northeastLoads,northeastPartialFacadeIds } from "../rough-ne";
import { swDraftOwners } from "../chunks/15-21490-9903/draft-sw";
import { southCentralDraftLoads } from "../chunks/15-21490-9903/drafts-south-central";
import { southeastDraftLoads } from "../chunks/15-21491-9903/southeast-first-pass/loads";
import type {RoughProfile} from "../construction/rough-owner";
import type { DraftOwner, DraftPlace } from "./draft-jobs";

/** Drafts never extend the reviewed registry. Duplicate sector ownership is a build error
 * rather than an order-sensitive overwrite. */
const owners = new Map<string, DraftOwner>();
/** Fixed exceptions are evidence in the owning modules, not a promotion of
 * the complete building. In particular do not replace even one visible
 * authored wall with generated windows and do not estimate unknown heights. */
const northSurveyed=new Set(["105867818","105870552","772956005"]);
const neSurveyed=new Set<string>([...northeastPartialFacadeIds,"3905079350","6984138200"]);
const swSurveyed=new Set(["1580486774","1580487334","1580511594","6984260190"]);
const nwSurveyed=new Set([
 "1580456644","1580473564","1580474764","1580607134","3115918087","3115924457",
 "3786344570","57228563","772955985","1580474964","1580475834","3904384920",
]);
const scSurveyed=new Set(["1580484734","57227805"]);
const scResidential=new Set([
 "1580483544","1580484774","1580484854","1580484904","1580484914","1580485514",
 "1580486064","1580487394","1580488574","1580488664","3725826546",
]);
const swResidential=new Set([
 "1580480064","1580480124","1580480364","1580480514","1580480564","1580480804",
 "1580480954","1580481104","1580483374","1580483444","1580486774","1580487194",
 "1580487264","1580487334","7114210149",
]);
// Written first-pass material hints are not a photographic claim. Marking
// a door schematic is intentionally limited to source-classified residences.
const scProfile=(id:string):RoughProfile=>scResidential.has(id)
 ? {type:"urban-residential",schematicEntrances:true,baseFacade:{wall:"chalk",roof:"fadedZincRoof"}}
 : {type:"urban-structure",baseFacade:id==="105867394"?{wall:"pale",roof:"roof"}:{wall:"panelConcrete",roof:"fadedZincRoof"}};
const ncPalette:Readonly<Record<string,RoughProfile>>={
 "1580456504":{type:"urban-residential",baseFacade:{wall:"rust",roof:"brownSlateRoof"}},
 "1580616074":{type:"urban-structure",baseFacade:{wall:"panelConcrete"}},
 "1580616954":{type:"urban-religion-worship",baseFacade:{wall:"pale"}},
 "1962756978":{type:"urban-leisure",baseFacade:{wall:"panelConcrete",roof:"fadedZincRoof"}},
 "3904506790":{type:"urban-structure",baseFacade:{wall:"warmBrick",roof:"weatheredGreenRoof"}},
 "4178825723":{type:"urban-structure",baseFacade:{wall:"warmBand",roof:"weatheredGreenRoof"}},
 "4346227766":{type:"urban-structure",baseFacade:{wall:"panelConcrete"}},
 "57228724":{type:"urban-gov",baseFacade:{wall:"pale",roof:"pale"}},
 "6992508280":{type:"urban-structure",baseFacade:{wall:"panelConcrete"}},
};
function addLazy(loads: Readonly<Record<string, () => Promise<DraftPlace>>>,baseExcept?:ReadonlySet<string>,profile?: (id:string)=>RoughProfile|undefined) {
  for (const [id, load] of Object.entries(loads)) {
    if (owners.has(id)) throw new Error("Duplicate Kondratovo sector owner: " + id);
    owners.set(id, baseExcept?.has(id)===false?{load,base:profile?{profile:profile(id)}:{}}:{load});
  }
}
addLazy(northCentralDraftLoads,northSurveyed,id=>ncPalette[id]);
addLazy(northeastLoads,neSurveyed);
addLazy(southeastDraftLoads); // the seven specific independent visible or uncertain profiles
addLazy(southCentralDraftLoads,scSurveyed,scProfile);
for (const [id, load] of Object.entries(northwestRoughOwners)) {
  if (owners.has(id)) throw new Error("Duplicate Kondratovo sector owner: " + id);
  const legacy=async()=>(await load()).place;
  owners.set(id,nwSurveyed.has(id)?{load:legacy}:{load:legacy,
    base:{load:async()=>{const owner=await load();return "placeBase" in owner?s=>owner.placeBase(s):owner.place;}}});
}
for (const [id, draw] of Object.entries(swDraftOwners)) {
  if (owners.has(id)) throw new Error("Duplicate Kondratovo sector owner: " + id);
  owners.set(id,swSurveyed.has(id)?{draw}:{draw,base:{profile:swResidential.has(id)?{type:"urban-residential",schematicEntrances:true}:{type:"urban-structure"}}});
}
export const draftOwners: ReadonlyMap<string, DraftOwner> = owners;
