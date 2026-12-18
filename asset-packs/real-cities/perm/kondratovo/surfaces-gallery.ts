import type { GalleryBuilder,GalleryField,GalleryModel,GalleryValues } from "@scenurgy/asset-sdk";
import { survey } from "./chunks/15-21490-9903/streets/survey";
import { buildSurfaces, type StreetLod } from "./street-surface";
const field:GalleryField={key:"lod",kind:"select",label:"Detail",group:"Representation",options:[
 {value:"near",label:"Near"},{value:"mid",label:"Mid"},{value:"far",label:"Far"}]};
const fields:readonly GalleryField[]=[field,{key:"view",kind:"select",label:"Camera",group:"View",options:[
 {value:"overview",label:"Street overview"},{value:"street",label:"Pedestrian eye level"}]}];
export const sourceCards:readonly GalleryBuilder[] = [
 {id:"perm-kondratovo-road-survey",name:"Карла Маркса · дороги и тротуары",description:"Physical street centrelines, surfaced footways and recorded crossings, locally measured in plan.",
 category:"Пермь / Кондратово / Улица",tags:["Kondratovo","Perm","Кондратово","дорога"],fields:[],presets:[
 {name:"Проезжая часть и дорожки",description:"Independent physical source features, not a single surface slab.",values:{}}],build:()=>buildSurfaces(survey,"streets")},
 {id:"perm-kondratovo-lawn-survey",name:"Карла Маркса · газоны",description:"Clipped mapped vegetation polygons preserve irregular islands and their holes.",
 category:"Пермь / Кондратово / Озеленение",tags:["Perm","lawn","газоны"],fields:[],presets:[
 {name:"Газоны участка",description:"Only the captured outline lobe inside this section.",values:{}}],build:()=>buildSurfaces(survey,"green")}
];
/** @param furniture Pack-local dressing, preserving the stable origin even when a mesh spans a tile.
 * @returns Scene entry for this exact street; camera presets never change the placement algorithm. */
export function streetCard(furniture?:(lod:StreetLod)=>GalleryModel):GalleryBuilder{
 function build(v:GalleryValues):GalleryModel{
  const lod=v.lod==="near"||v.lod==="far"?v.lod:"mid", road=buildSurfaces(survey),extras=furniture?.(lod);
  const close=v.view==="street";
  return {meshes:[...road.meshes,...(extras?.meshes??[])],facts:{...road.facts,...extras?.facts},stage:{
   profile:"landscape",floor:"none",sky:"day",atmosphere:{phase:.07,visibility:3200},
   camera:close?[-15.1,1.76,-109.8,7.8,5.3,-77,.96]:[-75,68,-160,4,0,-94,.8]}};
 }
 return {id:"perm-kondratovo-karl-marx",name:"Карла Маркса · Кондратово",description:"A measured section of the real street at No. 4 from one map tile. Walkways, lawn islands, crossings and buildings are separate selectable parts.",
 category:"Пермь / Кондратово",tags:["Perm","Пермь","Карла Маркса","Кондратово","real street"],featured:true,fields,
 presets:[{name:"Участок улицы",description:"Oblique view of the measured pilot from the junction.",values:{lod:"near",view:"overview"}},
 {name:"С тротуара",description:"At pedestrian eye height on the archived route.",values:{lod:"near",view:"street"}}],build};
}
