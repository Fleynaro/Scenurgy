import { defineWearable,type WearableBuilder } from "@scenurgy/asset-sdk";
import { opticalFitter, type OpticalMesh, type OpticalRecipe } from "./eyewear-fit";
import profiles from "./generated/eyewear-recipes";
import aviators from "./generated/original-aviators";
import sunglasses from "./generated/original-sunglasses";
import sleek from "./generated/original-sunglasses_sleek";

/** Mesh topology defines the item. Finish presets change only native
 * material selectors and share the same two optical source streams. */
function eyewear(mesh:OpticalMesh,profile:OpticalRecipe,display:string){
  const [frame,lenses]=profile.finish;
  const key=profile.selector.replaceAll("_","-");
  const defaults={
    frameTint:parseInt(frame.color.slice(1),16),lensTint:parseInt(lenses.color.slice(1),16),
    lensOpacity:Math.round(100*lenses.opacity),frameRoughness:Math.round(100*frame.roughness),
  };
  const builder:WearableBuilder={
    id:"wardrobe.ara-"+key,name:"Ara · "+display,
    description:"Original Ara "+display+". One removable frame with individually tinted lenses; fits the current nose and ears.",
    category:"accessory",strategy:"landmark",layer:"accessory",slots:["body:eyewear"],
    coverage:["head"],hiddenRegions:[],tags:["ara-original","ara-native","glasses",key],
    anchors:["leftEye","rightEye","leftEar","rightEar","nose"],clearance:0,
    thickness:profile.placement["temple.left"].radiusUm*2e-6,
    defaults,
    fields:[
      {key:"frameTint",label:"Frame tint",kind:"range",group:"Material",display:"color",min:0,max:0xffffff,step:1},
      {key:"lensTint",label:"Lens tint",kind:"range",group:"Material",display:"color",min:0,max:0xffffff,step:1},
      {key:"lensOpacity",label:"Lens tint opacity",kind:"range",group:"Material",min:20,max:100,step:1,unit:"%"},
      {key:"frameRoughness",label:"Frame roughness",kind:"range",group:"Material",min:11,max:95,step:1,unit:"%"},
    ],
    presets:[
      {name:"Original "+frame.name.replace(/ frame$/,""),description:"Exact original shape and finish.",values:defaults},
      {name:"Graphite and grey",description:"Same geometry with a low key frame and neutral lenses.",
        values:{...defaults,frameTint:0x383b3f,lensTint:0x26313b,lensOpacity:72}},
      {name:frame.metalness?"Brushed steel":"Grey acetate",description:"Same geometry with a pale frame and green tinted lenses.",
        values:{...defaults,frameTint:0xc3c3c3,lensTint:0x283529,lensOpacity:79,frameRoughness:39}},
    ],
    build:opticalFitter(mesh,profile),
  };
  const p=defineWearable(builder,["humanoid"]);
  return {...p,fit:{...p.fit,supportedSpecies:["ara-native"]}};
}
export const opticalProviders=[
  eyewear(aviators,profiles.aviators,"Aviator sunglasses"),
  eyewear(sunglasses,profiles.sunglasses,"Wayfarer sunglasses"),
  eyewear(sleek,profiles.sunglasses_sleek,"Sleek cat-eye sunglasses"),
] as const;

/** Tests look up source islands by role, never raw GLB indices or
 * per-product tables of vertex numbers. No mesh arrays are copied. */
export function opticalRegistry(){
  const signature=(mesh:OpticalMesh,recipe:OpticalRecipe)=>{
    const [frame,lens]=mesh.materials;
    if(!frame||!lens)throw Error("Incomplete optical source");
    return {id:"wardrobe.ara-"+recipe.selector.replaceAll("_","-"),
      recipe,frame:frame.parts,lens:lens.parts};
  };
  return [signature(aviators,profiles.aviators),signature(sunglasses,profiles.sunglasses),
    signature(sleek,profiles.sunglasses_sleek)];
}
