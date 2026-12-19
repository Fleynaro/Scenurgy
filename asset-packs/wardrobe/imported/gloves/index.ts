import {defineWearable,type GalleryField,type GalleryMesh,type WearableBuilder} from "@scenurgy/asset-sdk";
import {fit,proxy} from "../fit";
import gloves from "./generated/gloves";

const source=proxy(gloves);

/** Preserve the original charts, including authored multiple tile repeats. */
function tiled(draw:GalleryMesh,part:string,metallic=0):GalleryMesh {
  if(!draw.surfaceMap)throw Error("Expected original surface");
  return {...draw,part,material:"ara."+part,metallic,surfaceMap:{...draw.surfaceMap,repeatV:true}};
}

/** @param common - Standard dye, finish and procedural texture settings.
 * @returns One original pair, independently removable from the hands. */
export function leatherGloves(common:readonly GalleryField[]){
  const description="Original Ara export "+source.source+", fitted to this body.";
  const defaults={dye:0x121212,roughness:38,wear:0,texture:"512"};
  const provider:WearableBuilder={
    id:"wardrobe.ara-gloves",name:"Ara · Leather gloves",description,
    category:"clothing",layer:"protective",strategy:"skinned",slots:["body:hands"],
    coverage:["leftHand","rightHand","leftForearm","rightForearm"],hiddenRegions:[],
    tags:["ara-original","ara-native",source.id,source.source],anchors:[],
    clearance:.002,thickness:.002,defaults,fields:common,
    presets:[{name:"Source palette",description,values:defaults},
      {name:"Copper",description:"Alternate procedural finish on the same source stock.",values:{...defaults,dye:0x854728}}],
    occlusion:()=>source.occlusion,
    build(ctx){return fit(source,ctx,"leather").map(draw=>tiled(draw,"gloves"));},
  };
  const piece=defineWearable(provider,["humanoid"]);
  return {...piece,exclusiveGroups:["ara-exposed-forearm"],fit:{...piece.fit,supportedSpecies:["ara-native"]}};
}
