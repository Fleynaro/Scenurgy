import { defineWearable, type GalleryField, type GalleryMesh, type WearableBuilder } from "@scenurgy/asset-sdk";
import {fit,proxy} from "../fit";
import stock from "./generated/bangles";

// This is the upstream three-loop right-wrist article, not three copies of
// one resized watch strap. Its exported colour options share one rest mesh.
const p=proxy(stock);

/** These precise source charts tile beyond one V interval. Declare
 * repeat addressing for their procedural raster, not an atlas remap.
 * Other original wardrobe providers keep clamped V and their old pixels. */
function periodic(mesh:GalleryMesh):GalleryMesh {
  const map=mesh.surfaceMap;
  if(!map)throw Error("Missing original Ara tile surface");
  return {...mesh,surfaceMap:{...map,repeatV:true}};
}

/** @param fields - Standard procedural pigment, finish, wear, raster resolution.
 * @returns One detachable article on the existing wrist channel. */
export function wristBangles(fields:readonly GalleryField[]) {
  const description="Original Ara export "+p.source+"; one shared cut with editable finish.";
  const defaults={dye:0xd9a441,roughness:35,wear:0,texture:"512"};
  const wearable:WearableBuilder={
    id:"wardrobe.ara-"+p.id,name:"Ara · Right wrist bangles",description,
    layer:"accessory",strategy:"skinned",category:"accessory",slots:["body:wrists"],
    coverage:["rightForearm"],tags:["ara-original","ara-native",p.id,p.source],
    hiddenRegions:[],anchors:[],clearance:.003,thickness:.002,defaults,fields,
    presets:[{name:"Source palette",description,values:defaults},
      {name:"Slate",description:"Same shape with procedurally recolored surface.",values:{...defaults,dye:0x50667b}}],
    occlusion:()=>p.occlusion,
    build(ctx){
      return fit(p,ctx,"metal").map(periodic).map(d=>({...d,part:"right.bangles",material:"ara.bangles",metallic:.95}));
    },
  };
  const item=defineWearable(wearable,["humanoid"]);
  return {...item,exclusiveGroups:["ara-exposed-forearm"],fit:{...item.fit,supportedSpecies:["ara-native"]}};
}
