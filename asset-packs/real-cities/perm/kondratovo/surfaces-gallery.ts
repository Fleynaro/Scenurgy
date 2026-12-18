import type { GalleryBuilder,GalleryField,GalleryModel,GalleryValues } from "@scenurgy/asset-sdk";
import { neutralPreviewGround } from "./preview-ground";
import { survey } from "./chunks/15-21490-9903/streets/survey";
import { buildSurfaces, type StreetLod } from "./street-surface";
import { cameraFromSurvey,nativeModel,obliqueCamera } from "./native-frame";
const field:GalleryField={key:"lod",kind:"select",label:"Detail",group:"Representation",options:[
 {value:"near",label:"Near"},{value:"mid",label:"Mid"},{value:"far",label:"Far"}]};
const fields:readonly GalleryField[]=[field,{key:"view",kind:"select",label:"Camera",group:"View",options:[
 {value:"overview",label:"Street overview"},{value:"street",label:"Public panorama: along Karl Marx"},
 {value:"school",label:"Public panorama: arts school and residential wings"}]}];
export const sourceCards:readonly GalleryBuilder[] = [
 {id:"perm-kondratovo-road-survey",name:"Карла Маркса · дороги и тротуары",description:"Physical street centrelines, surfaced footways and recorded crossings, locally measured in plan.",
 category:"Пермь / Кондратово / Улица",tags:["Kondratovo","Perm","Кондратово","дороги"],fields:[],presets:[
 {name:"Проезжая часть и дорожки",description:"Independent physical source features, not a single surface slab.",values:{}}],build:()=>nativeModel(buildSurfaces(survey,"streets"))},
 {id:"perm-kondratovo-lawn-survey",name:"Карла Маркса · газоны",description:"Clipped mapped vegetation polygons preserve irregular islands and their holes.",
 category:"Пермь / Кондратово / Озеленение",tags:["Perm","lawn","газоны"],fields:[],presets:[
 {name:"Газоны участка",description:"Only the captured outline lobe inside this section.",values:{}}],build:()=>nativeModel(buildSurfaces(survey,"green"))}
];
/** Public panorama camera heights are estimates, unlike the stored horizontal capture positions.
 * Horizontal and vertical FOV agree exactly at the reference's 480:306 aspect ratio; Models
 * correctly reveals more or less at the sides when the user's viewport is a different shape. */
export const surveyViews={
 street:cameraFromSurvey(-6.745377,2.2,-119.394621,0,0,90,480/306),
 school:cameraFromSurvey(17.59,2.2,-129.089,267,6,77,480/306),
};
/** @param furniture Pack-local dressing, preserving the stable origin even when a mesh spans a tile.
 * @returns Scene entry for this exact street; camera presets never change the placement algorithm. */
export function streetCard(furniture?:(lod:StreetLod)=>GalleryModel):GalleryBuilder{
 function build(v:GalleryValues):GalleryModel{
  const lod=v.lod==="near"||v.lod==="far"?v.lod:"mid",road=buildSurfaces(survey,undefined,lod),extras=furniture?.(lod);
  const pieces=[...road.meshes,...(extras?.meshes??[])],support=neutralPreviewGround(pieces);
  return {...nativeModel({meshes:[support,...pieces]}),facts:{...road.facts,...extras?.facts,
   "Outside surveyed strip":"Neutral presentation support only, not mapped street or vegetation",
   "Map -> native frame":"east/up/north -> east/up/south; clockwise geographic heading; no mirrored street",
   "Panorama views":"Actual stations in primary tile; estimated camera height, constant ground datum"},
   stage:{profile:"landscape",floor:"none",sky:"day",atmosphere:{phase:.07,visibility:3200},
   camera:v.view==="street"?surveyViews.street:v.view==="school"?surveyViews.school:obliqueCamera(support)}};
 }
 return {id:"perm-kondratovo-karl-marx",name:"Карла Маркса · Кондратово",description:"Обмеренный участок возле дома №4 и общественного здания школы искусств. Покрытия, переходы, озеленение и здания остаются отдельными объектами.",
 category:"Пермь / Кондратово",tags:["Perm","Пермь","Карла Маркса","Кондратово","real street"],featured:true,fields,
 presets:[{name:"Участок улицы",description:"Общий вид всей собранной части улицы.",values:{lod:"near",view:"overview"}},
 {name:"С тротуара",description:"Обзор вдоль улицы: реальная публичная станция панорамы B.",values:{lod:"near",view:"street"}},
 {name:"Школа искусств · с улицы",description:"Общий фасад с публичной станции E; это не схема учреждения.",values:{lod:"near",view:"school"}}],build};
}
