import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";
import { hammerDesign } from "./identity";
/** @param group - Panel. @param label - Display name. @param value - Default. @param min - Minimum.
 * @param max - Maximum. @param step - GUI step. @param unit - Display suffix. */
function range(group:string,label:string,value:number,min:number,max:number,step:number,unit:string){
  return {kind:"range" as const,group,label,value,min,max,step,unit};
}
const hull="Hull", aft="Drive", paint="Appearance";
const controls={
  length:range(hull,"Reference hull length",116,88,144,1,"m"),
  jaw:range(hull,"Bow jaw height",1,0.82,1.22,0.01,"×"),
  jawGap:range(hull,"Bow recess half-width",3,2.2,3.8,0.1,"m"),
  bodyBeam:range(hull,"Cargo section radius",7.9,6.5,9.4,0.1,"m"),
  bands:range(hull,"Cargo collar count",5,3,7,1,""),
  truss:range(hull,"Outrigger length",16,13.5,18.5,0.1,"m"),
  radius:range(aft,"Aft bell radius",4.9,4.3,5.4,0.1,"m"),
  power:range(aft,"Engine emission",57,0,100,1,"%"),
  wear:range(paint,"Enamel wear",47,0,100,1,"%"),
  main:{...range(paint,"Enamel",0xd2cfc0,0,0xffffff,1,""),display:"color" as const},
  stripe:{...range(paint,"Identification stripe",0xba8641,0,0xffffff,1,""),display:"color" as const},
};
export type HammerControls={readonly [K in keyof typeof controls]:(typeof controls)[K]["value"]};
export type HammerParameters=HammerControls&{readonly design:typeof hammerDesign};
export const hammerDefaults=Object.fromEntries(Object.entries(controls).map(([k,f])=>[k,f.value])) as HammerControls;
export const hammerFields:readonly GalleryField[]=Object.entries(controls).map(([key,{value:_,...field}])=>({key,...field}));
/** @param source - Sparse or exact controls. @returns Bounded admitted values. */
export function decodeHammerParameters(source:unknown):HammerParameters{
  if(!source || typeof source!=="object" || Array.isArray(source) || ("design" in source && source.design!==hammerDesign))throw new ContractFault("InvalidRequirement","/hammer","Invalid corvette edition");
  const {design:_,...raw}=source as Record<string,unknown>;
  return {...(checkedGalleryValues({fields:hammerFields},{...hammerDefaults,...raw}) as HammerControls),design:hammerDesign};
}
