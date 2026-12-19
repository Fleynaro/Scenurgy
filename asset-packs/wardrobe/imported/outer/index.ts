import { defineWearable, type GalleryField, type WearableBuilder, type WearableFitContext } from "@scenurgy/asset-sdk";
import { araBinding } from "@scenurgy/characters-pack/ara-binding";
import { fit } from "../fit";
import { smartJacket } from "./stock";

/** Narrow the original mask to sleeves only; keep the open front fully backed
 * by real skin. No extra body mask when the insert is removed. */
function sleeveMask(body:WearableFitContext["body"]){
  const stock=araBinding(body);
  const arm=new Set<number>();
  for(const side of ["left","right"])for(const region of ["UpperArm","Forearm"]){
    for(const i of stock.triangles(side+region,0))arm.add(i);
  }
  return smartJacket.shell.occlusion.filter(i=>arm.has(i));
}

/** @param ctx - Admitted wearer and detachable inset controls.
 * @returns Original shell plus an optional, separately pickable panel.
 * The torso reservation is local to this cut; no mesh is consumed or
 * hidden from a separately equipped garment. */
function build(ctx:WearableFitContext){
  if(ctx.worn?.("body:torso").length)throw Error("Tailored jacket requires a free torso");
  const mask=sleeveMask(ctx.body);
  const inset=!ctx.values.inset?[]:fit({...smartJacket.inset,occlusion:mask},
    {...ctx,values:{...ctx.values,dye:ctx.values.insetDye??0xe4e5dc}},"woven")
    .map(m=>({...m,part:"inset.surface"}));
  const shell=fit({...smartJacket.shell,occlusion:mask},{
    ...ctx,
    worn(slot){return slot==="body:torso"?inset:(ctx.worn?.(slot)??[]);},
  },"suiting");
  return [...shell,...inset];
}

export function smartOuterwear(fields:readonly GalleryField[]){
  const defaults={inset:true,dye:0x394357,insetDye:0xdedacb,roughness:79,wear:13,texture:"512"};
  const builder:WearableBuilder={
    id:"wardrobe.ara-smart-jacket",name:"Ara · Tailored jacket",
    description:"Original Ara shell with a removable shirt front. Requires a free torso; not compatible with a separate polo or T-shirt.",
    strategy:"skinned",category:"clothing",layer:"outer",slots:["body:torso","body:arms"],
    exclusiveSlots:["body:torso"],
    coverage:["chest","abdomen","leftUpperArm","rightUpperArm","leftForearm","rightForearm"],
    hiddenRegions:[],tags:["ara-original","ara-native","outerwear","twill",smartJacket.shell.source],
    anchors:[],clearance:.005,thickness:.005,
    defaults,fields:[...fields,
      {key:"inset",label:"Collar and shirt front",group:"Construction",kind:"toggle"},
      {key:"insetDye",label:"Inset shirt dye",group:"Material",kind:"range",min:0,max:0xffffff,step:1,display:"color"}],
    presets:[
      {name:"Navy and ivory",description:"Blue-grey jacket with original warm off-white inset.",values:defaults},
      {name:"Dry clay",description:"Clay twill, dark contrasting inset.",values:{...defaults,dye:0x7c4133,insetDye:0x29343e,wear:18}},
    ],
    occlusion:sleeveMask,build
  };
  const provider=defineWearable(builder,["humanoid"]);
  return {...provider,exclusiveGroups:["ara-outer-jacket"],fit:{...provider.fit,supportedSpecies:["ara-native"]}};
}
