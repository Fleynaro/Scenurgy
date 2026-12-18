import type {GalleryBuilder} from "@scenurgy/asset-sdk";
import type {Place} from "../stream/owners.generated";
/** Feature branch registration: exactly one independent named builder per complete archive group, including across source-sheet boundaries. */
type LoadHouse=()=>Promise<{house:{place:Place;card:GalleryBuilder}}>;
const modules:Record<string,LoadHouse>={
 "1580384364":()=>import("../chunks/15-21491-9902/rough-ne/1580384364"),
 "1580389184":()=>import("../chunks/15-21491-9902/rough-ne/1580389184"),
 "1580390464":()=>import("../chunks/15-21491-9902/rough-ne/1580390464"),
 "1580390514":()=>import("../chunks/15-21491-9902/rough-ne/1580390514"),
 "1580390594":()=>import("../chunks/15-21491-9902/rough-ne/1580390594"),
 "1580390644":()=>import("../chunks/15-21491-9902/rough-ne/1580390644"),
 "1580390954":()=>import("../chunks/15-21491-9902/rough-ne/1580390954"),
 "1580391474":()=>import("../chunks/15-21491-9902/rough-ne/1580391474"),
 "1580391514":()=>import("../chunks/15-21491-9902/rough-ne/1580391514"),
 "1580391544":()=>import("../chunks/15-21491-9902/rough-ne/1580391544"),
 "1580391814":()=>import("../chunks/15-21491-9902/rough-ne/1580391814"),
 "1580391894":()=>import("../chunks/15-21491-9902/rough-ne/1580391894"),
 "1580391964":()=>import("../chunks/15-21491-9903/rough-ne/1580391964"),
 "1580394574":()=>import("../chunks/15-21491-9902/rough-ne/1580394574"),
 "1580394794":()=>import("../chunks/15-21491-9902/rough-ne/1580394794"),
 "1580394984":()=>import("../chunks/15-21491-9902/rough-ne/1580394984"),
 "1984739701":()=>import("../chunks/15-21491-9902/rough-ne/1984739701"),
 "3530479625":()=>import("../chunks/15-21491-9902/rough-ne/3530479625"),
 "3555532275":()=>import("../chunks/15-21491-9902/rough-ne/3555532275"),
 "3904604730":()=>import("../chunks/15-21491-9902/rough-ne/3904604730"),
 "3904850770":()=>import("../chunks/15-21491-9902/rough-ne/3904850770"),
 "3905079350":()=>import("../chunks/15-21491-9902/rough-ne/3905079350"),
 "4123505952":()=>import("../chunks/15-21491-9903/rough-ne/4123505952"),
 "4137120606":()=>import("../chunks/15-21491-9902/rough-ne/4137120606"),
 "4155247136":()=>import("../chunks/15-21491-9902/rough-ne/4155247136"),
 "4155247226":()=>import("../chunks/15-21491-9902/rough-ne/4155247226"),
 "4155247346":()=>import("../chunks/15-21491-9902/rough-ne/4155247346"),
 "4155247406":()=>import("../chunks/15-21491-9902/rough-ne/4155247406"),
 "4346379016":()=>import("../chunks/15-21491-9903/rough-ne/4346379016"),
 "4346419816":()=>import("../chunks/15-21491-9903/rough-ne/4346419816"),
 "4346544566":()=>import("../chunks/15-21491-9902/rough-ne/4346544566"),
 "4353382956":()=>import("../chunks/15-21491-9902/rough-ne/4353382956"),
 "4353383166":()=>import("../chunks/15-21491-9902/rough-ne/4353383166"),
 "4499845020":()=>import("../chunks/15-21491-9902/rough-ne/4499845020"),
 "6457142262":()=>import("../chunks/15-21491-9902/rough-ne/6457142262"),
 "6457155372":()=>import("../chunks/15-21491-9902/rough-ne/6457155372"),
 "6457356422":()=>import("../chunks/15-21491-9902/rough-ne/6457356422"),
 "6799224734":()=>import("../chunks/15-21491-9902/rough-ne/6799224734"),
 "6799224764":()=>import("../chunks/15-21491-9902/rough-ne/6799224764"),
 "6799224774":()=>import("../chunks/15-21491-9902/rough-ne/6799224774"),
 "6799224784":()=>import("../chunks/15-21491-9902/rough-ne/6799224784"),
 "6799776214":()=>import("../chunks/15-21491-9902/rough-ne/6799776214"),
 "6799776224":()=>import("../chunks/15-21491-9902/rough-ne/6799776224"),
 "6799776234":()=>import("../chunks/15-21491-9902/rough-ne/6799776234"),
 "6799776244":()=>import("../chunks/15-21491-9902/rough-ne/6799776244"),
 "6799776254":()=>import("../chunks/15-21491-9902/rough-ne/6799776254"),
 "6984132810":()=>import("../chunks/15-21491-9902/rough-ne/6984132810"),
 "6984132950":()=>import("../chunks/15-21491-9902/rough-ne/6984132950"),
 "6984133470":()=>import("../chunks/15-21491-9902/rough-ne/6984133470"),
 "6984133730":()=>import("../chunks/15-21491-9902/rough-ne/6984133730"),
 "6984138200":()=>import("../chunks/15-21491-9902/rough-ne/6984138200"),
 "6985990110":()=>import("../chunks/15-21491-9902/rough-ne/6985990110"),
 "6985991040":()=>import("../chunks/15-21491-9902/rough-ne/6985991040"),
 "6986001330":()=>import("../chunks/15-21491-9903/rough-ne/6986001330"),
 "6986001940":()=>import("../chunks/15-21491-9902/rough-ne/6986001940"),
 "6986031570":()=>import("../chunks/15-21491-9902/rough-ne/6986031570"),
 "6992605600":()=>import("../chunks/15-21491-9902/rough-ne/6992605600"),
};
export const northeastLoads:Record<string,()=>Promise<Place>>=Object.fromEntries(
 Object.entries(modules).map(([id,load])=>[id,()=>load().then(m=>m.house.place)]));
/** Asset-browser lookup for one building; does not initialize its 56 neighbours. */
export async function northeastCardFor(id:string):Promise<GalleryBuilder|undefined>{
 const module=modules[id];return module?(await module()).house.card:undefined;
}
export const northeastDraftIds=Object.keys(modules);
export const northeastPartialFacadeIds=["1580384364","1580394794","1580394984","1984739701","4123505952","4137120606","4499845020","6799776254"] as const;
