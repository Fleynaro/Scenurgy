import type { GalleryBuilder,GalleryField,GalleryValues } from "@scenurgy/asset-sdk";
import type { Controls } from "./builder";

const base={height:1.82,crest:1,armorColor:0xe1e0d9,unitColor:0x516e59,wear:.82,seed:41,lod:"near"} as const;
const fields:readonly GalleryField[]=[
  {key:"height",label:"Standing height",group:"Build",kind:"range",min:1.55,max:2.14,step:.01,unit:"m"},
  {key:"crest",label:"Helmet crest profile",group:"Helmet",kind:"range",min:.84,max:1.17,step:.01},
  {key:"armorColor",label:"Shell paint",group:"Finish",kind:"range",min:0,max:16777215,step:1,display:"color"},
  {key:"unitColor",label:"Unit markings",group:"Finish",kind:"range",min:0,max:16777215,step:1,display:"color"},
  {key:"wear",label:"Field abrasion",group:"Finish",kind:"range",min:0,max:1,step:.01},
  {key:"seed",label:"Abrasion seed",group:"Finish",kind:"range",min:0,max:65535,step:1},
  {key:"lod",label:"Distance detail",group:"Build",kind:"select",options:[{value:"near",label:"Near"},{value:"mid",label:"Mid"},{value:"far",label:"Far"}]},
];
/** All external controls are validated at the gallery boundary, before allocating
 * buffers. In particular wear=0 and black dye are not replaced with defaults. */
export function controls(v:GalleryValues):Controls{
  const read=(k:Exclude<keyof Controls,"lod">)=>{
    const f=fields.find(x=>x.key===k),n=v[k]??base[k];
    if(f?.kind!=="range"||typeof n!=="number"||!Number.isFinite(n)||n<f.min||n>f.max||(f.step===1&&!Number.isInteger(n)))throw RangeError("Invalid clone control "+k);
    return n;
  };
  const lod=v.lod??base.lod;if(lod!=="near"&&lod!=="mid"&&lod!=="far")throw RangeError("Invalid clone distance");
  return {lod,height:read("height"),crest:read("crest"),armorColor:read("armorColor"),unitColor:read("unitColor"),wear:read("wear"),seed:read("seed")};
}
/** A normal, always available Models card. A private surveying cache or opt-in
 * must never gate access to a procedural object. The assembly and motion compile
 * only when this character is actually selected. */
export const clonePhaseOneGallery:GalleryBuilder={
  id:"clone-trooper-phase-i-draa",name:"Clone Trooper · Phase I · Draa",category:"Characters",rigged:true,
  description:"41st unit field armour with a finned helmet, smoked T visor, green cuirass and patellas. All parts and finishes are constructed procedurally.",
  tags:["Clone Trooper","Draa","41st","Phase I","Republic","Humanoid"],fields,geometryQuality:true,
  presets:[{name:"41st · Draa",description:"Ivory field shell, forest-green unit chevrons and crested Phase I helmet.",values:{...base}},
    {name:"Clean inspection",description:"Unabraded shell, cooler unit pigment and a lower crest; independent editable controls.",values:{...base,unitColor:0x405e60,wear:0,crest:.90,seed:8}}],
  async build(v){const {CloneTrooperPhaseOneBuilder:B}=await import("./builder");return new B().build(controls(v)).model;},
  async buildGeometry(v,c){const {CloneTrooperPhaseOneBuilder:B}=await import("./builder");return new B().build(controls(v),c.geometryQuality).model;},
  async buildInspection(v,q,c){const {CloneTrooperPhaseOneBuilder:B}=await import("./builder");return new B().build(controls(v),c?.geometryQuality,q).model;}
};
