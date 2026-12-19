import {sourceChart} from "../ara-binding";
import type { AssetConstruction, EquipmentBody, GalleryValues } from "@scenurgy/asset-sdk";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import { canonicalHash } from "@scenurgy/contracts";
import { withHeadControl } from "@scenurgy/characters-deprecated-pack/appearance";
import { bindBody } from "@scenurgy/characters-deprecated-pack/kit";
import {
  linkHuman, linkSpecies, charactersManifest, palette, speciesIds, parameters, resolveSpecies,
} from "../index";
export const equipmentOmitFields:readonly string[]=[];

/** @param kind - Registered product. @param values - Raw editor controls.
 * @param instanceId - Optional caller-owned actor key.
 * @param observeConstruction - Optional semantic inventory observer for gameplay.
 * @returns A fresh neutral Ara skin for a single garment composition;
 * registration uses the actual binder's eye joints, never the previous head. */
export async function buildEquipmentBody(
  kind:"human"|"species",values:GalleryValues,instanceId?:string,observeConstruction?:(inventory:AssetConstruction)=>void
):Promise<EquipmentBody>{
  const {lod="near",...input}=values;
  const level=["near","mid","far"].indexOf(String(lod));
  if(level<0||(kind!=="human"&&kind!=="species"))throw Error("Invalid Ara performer");
  const raw=parameters(input);
  const sculpt=resolveSpecies(raw);
  let inventory: AssetConstruction | undefined;
  function observe(c:AssetConstruction){inventory=c;}
  const model=await buildGalleryProvider(charactersManifest,kind==="human"?linkHuman:linkSpecies,
    raw,level,1,palette(raw,level),undefined,"assembly",observe);
  if(!inventory)throw Error("Unregistered Ara construction");
  observeConstruction?.(inventory);
  const parents=speciesIds.filter(key=>raw[key]>0);
  const first=parents[0];
  const species=!first?"human":parents.length===1&&raw[first]===1?first:"hybrid";
  // Eye parts are placed at local eye centres. Convert through the same
  // hierarchy the SDK validated for this build instead of remorphing twice.
  const checked=inventory;
  function datum(id:string){
    let x=0,y=0,z=0;
    let name:string|undefined=id;
    while(name){
      const part=checked.parts.find(item=>item.id===name);
      if(!part)throw Error("Missing Ara eye registration: "+name);
      const [dx,dy,dz]=part.pose.position;
      x+=dx;y+=dy;z+=dz;name=part.parent;
    }
    return [x,y,z] as const;
  }
  const body=bindBody(withHeadControl(model),checked,sculpt,level,{
    instanceId:instanceId??"ara:"+await canonicalHash([kind,raw]),species,
  },{left:datum("leftEye"),right:datum("rightEye")});
  const {target}=body;
  return {...body,sourceChart:sourceChart(sculpt,level),target:{...target,morphology:{...target.morphology,
    tags:[...target.morphology.tags,"ara-native"]}}};
}
