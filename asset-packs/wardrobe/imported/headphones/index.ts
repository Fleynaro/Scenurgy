import { defineWearable,type WearableBuilder } from "@scenurgy/asset-sdk";
import { headphoneDraw } from "./fit";

export const headphoneId="wardrobe.ara-headphones";
export const headphoneDefaults={shellTint:0x17181b,padTint:0x2b2d31,shellRoughness:40,padRoughness:75};
const builder:WearableBuilder={
  id:headphoneId,name:"Ara · Over-ear headphones",
  description:"Original Ara headphones with independent shell and pad finishes. Fit is limited to explicitly selected Buzz or Bald wearers; the headset never changes hair.",
  category:"accessory",strategy:"landmark",layer:"accessory",slots:["body:headwear"],
  exclusiveSlots:["body:headwear"],
  coverage:["head"],hiddenRegions:[],incompatibleRegions:["crown"],
  anchors:["leftEar","rightEar"],clearance:0,thickness:.028,
  tags:["ara-original","ara-native","headphones","ara-preview-short-hair"],defaults:headphoneDefaults,
  fields:[
    {key:"shellTint",label:"Shell and arch tint",display:"color",kind:"range",group:"Material",min:0,max:0xffffff,step:1},
    {key:"padTint",label:"Cushion tint",display:"color",kind:"range",group:"Material",min:0,max:0xffffff,step:1},
    {key:"shellRoughness",label:"Shell roughness",kind:"range",group:"Material",min:18,max:95,step:1},
    {key:"padRoughness",label:"Pad roughness",kind:"range",group:"Material",min:40,max:100,step:1},
  ],
  presets:[
    {name:"Graphite (original)",description:"Original geometry and solid Ara finish.",values:headphoneDefaults},
    {name:"Ivory shell",description:"The same stock with ivory plastic and charcoal pads.",values:{...headphoneDefaults,shellTint:0xe9e9ec,padTint:0x303039,shellRoughness:52}},
  ],
  build(ctx){
    const hair=ctx.body.traits?.hair;
    if(hair!=="buzz"&&hair!=="bald")
      throw Error("Ara headphones currently fit only Buzz or Bald hair. Select one on the character explicitly; the headset never changes hair.");
    return headphoneDraw(ctx.body,ctx.values).meshes;
  },
};
const provider=defineWearable(builder,["humanoid"]);
export default {...provider,fit:{...provider.fit,supportedSpecies:["ara-native"]}};
