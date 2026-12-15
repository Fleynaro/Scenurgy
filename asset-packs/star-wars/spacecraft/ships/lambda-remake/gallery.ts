import type { GalleryBuilder,GalleryBuildContext,GalleryValues } from "@scenurgy/asset-sdk";
import {levels} from "../../shared/carrier-gallery";
import {controls,defaults,recipe,title,type Controls} from "./contract";

/** @param name - Gallery title. @param description - Purpose of the preset.
 * @param patch - Numeric assignments on top of the measured source.
 * @returns Reproducible editable values, not a geometry conditional. */
const preset = (name:string,description:string,patch:Partial<Controls>)=>({
  name,description,values:{...defaults,...patch,lod:"near"},
});

/** @param values - Inspector recipe. @param context - Geometry ceiling, independent of PBR.
 * @returns The verified shell at the requested distance. Delay decoding until selected. */
async function build(values:GalleryValues,context?:GalleryBuildContext){
  const {p,lod}=recipe(values);
  const level=levels.findIndex(entry=>entry.value===lod);
  if(level<0) throw RangeError("Invalid shuttle LOD");
  const { inspect }=await import("./builder");
  return inspect(p,context?.geometryQuality==="eco" ? Math.max(1,level) : level);
}

export const remakeGallery:GalleryBuilder={
  id:"lambda-remake",name:title,category:"Vehicles",
  description:"Experimental independent edition from Quiznos323's Imperial Shuttle (CC BY-NC-SA 4.0). Adjustable foil span, landing supports, boarding ramp and new procedural finishes.",
  tags:["Star Wars","Lambda","T-4a","Shuttle","Remake","Quiznos323"],
  fields:[...controls,{key:"lod",kind:"select",label:"Geometry detail",group:"Representation",options:levels}],
  geometryQuality:true,
  presets:[
    preset("Reference · Flight","Authored proportions, undercarriage retracted.",{}),
    preset("Reference · Arrival","Feet planted, side foils raised and ramp extended.",
      {gearTravel:100,fold:100,ramp:100,exhaust:0}),
    preset("Transition","Outboard panels folding, wells opening and feet emerging.",
      {fold:55,gearTravel:61,exhaust:34}),
    preset("Polar service","Longer wing panels, shorter fin and steel-grey detailing.",
      {span:119,fin:89,ivory:0xb6c1cb,grey:0x546476,wear:46,polish:24,panelContrast:77}),
    preset("Diplomatic","Polished warm lacquer, dark glazing and extended upper foil.",
      {fin:116,span:90,ivory:0xf2e5ce,grey:0x6d4740,seatColor:0x4f2422,wear:6,polish:83}),
  ],
  build,buildGeometry:build,
};
