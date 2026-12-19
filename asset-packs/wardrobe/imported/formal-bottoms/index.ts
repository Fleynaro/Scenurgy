import { defineWearable, type GalleryField, type WearableBuilder } from "@scenurgy/asset-sdk";
import { fit, proxy } from "../fit";
import original from "./generated/toigo-formal-trousers";

const source=proxy(original);
if(source.sourceFaces.length!==1672||source.sourceFaces.some((id,i)=>id!==i))
  throw Error("Unknown original formal trouser panel");

/** One unmodified original trouser pattern independent of the separately
 * researched jacket. Colors are material presets over the same authored
 * faces, UVs and morph binding on the current wearer. */
export function formalTrousers(fields:readonly GalleryField[]){
  const defaults={dye:0x303844,roughness:87,wear:9,texture:"512"};
  const builder:WearableBuilder={
    id:"wardrobe.ara-toigo-formal-trousers",name:"Ara · Straight formal trousers",
    description:"Original straight full-length Toigo trousers. An independent lower garment, without the jacket.",
    strategy:"skinned",category:"clothing",layer:"base",
    slots:["body:waist","body:legs"],anchors:[],coverage:["pelvis","leftThigh","rightThigh","leftShin","rightShin"],
    hiddenRegions:[],clearance:.003,thickness:.004,tags:["ara-original","ara-native","formalwear","tailoring-foot-support",source.source],
    fields,defaults,presets:[
      {name:"Graphite suiting",description:"Dark fine woven suiting on the original pattern.",values:defaults},
      {name:"Stone",description:"Pale grey woven suiting; identical fit and stock.",
       values:{...defaults,dye:0x7d786f,roughness:91,wear:15}},
      {name:"Umber",description:"Warm brown cloth; no extra meshes.",
       values:{...defaults,dye:0x51443c,roughness:94,wear:24}},
    ],
    occlusion:()=>source.occlusion,build(ctx){return fit(source,ctx,"suiting");},
  };
  const provider=defineWearable(builder,["humanoid"]);
  return {...provider,fit:{...provider.fit,supportedSpecies:["ara-native"]}};
}
