import {GallerySurfaceMapBudget,rigBuffers,type GalleryModel,type GalleryValues} from "@scenurgy/asset-sdk";
import {compactFullCity} from "./construction/compact-full-city";
import {groundStudyCard} from "./perm/kondratovo/terrain/two-shops-study";
import {scMemorialCard} from "./perm/kondratovo/chunks/15-21490-9903/drafts-south-central/streets/public-memorial";
import {northwestSportgroundCard} from "./perm/kondratovo/chunks/15-21490-9902/northwest-sportgrounds";
import {northwestPlaygroundCard} from "./perm/kondratovo/chunks/15-21490-9902/northwest-playgrounds";
import { stagedGallery,type GalleryBuilder } from "@scenurgy/asset-sdk";
import { sourceCards, streetCard } from "./perm/kondratovo/surfaces-gallery";
import { buildDistrictDressing, featureCards } from "./perm/kondratovo/features";
import {buildRegionalContext,promotedGroups} from "./perm/kondratovo/area/district";
import {areaTiles} from "./perm/kondratovo/area/catalog.generated";
import {southCentralRoadCards} from "./perm/kondratovo/chunks/15-21490-9903/drafts-south-central/streets/centerline-cards";
import {roadInspectionCards} from "./perm/kondratovo/area/road-inspection-cards";
import {kamaVergeSpanCard} from "./perm/kondratovo/chunks/15-21491-9903/kama-verge-utility-span";
import {draftCards} from "./perm/kondratovo/area/draft-cards";
import {draftOwners} from "./perm/kondratovo/area/draft-owners";
import {draftJobs,drawDraftJobs} from "./perm/kondratovo/area/draft-jobs";
import {observedCard,Survey} from "./construction/observed-model";
import { nativeModel } from "./perm/kondratovo/native-frame";
import {drawSadovoeCourt} from "./perm/kondratovo/chunks/15-21490-9903/streets/sadovoe-court";
import {yablokovaFour} from "./perm/kondratovo/chunks/15-21491-9901/northeast-expansion/yablokova-four";
import {yablokovaSix,yablokovaSixSource} from "./perm/kondratovo/chunks/15-21492-9901/northeast-expansion/yablokova-six";
import {yablokovaHousingStrip} from "./perm/kondratovo/chunks/15-21492-9901/yablokova-housing-strip";
import {northwestRowHomes} from "./perm/kondratovo/chunks/15-21491-9901/northwest-residential-row";
import {eastMidDistrictCards} from "./perm/kondratovo/chunks/15-21492-9901/east-mid-archive/district-layer";
import {northwestHousingCards} from "./perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
const northwestArchiveCards:GalleryBuilder[]=northwestHousingCards.map(card=>({...card,build:async v=>nativeModel(await card.build(v))}));
const eastMidShellCards:GalleryBuilder[]=eastMidDistrictCards.map(card=>({...card,build:async v=>nativeModel(await card.build(v))}));
const northwesternShellCards:GalleryBuilder[]=northwestRowHomes.map(({card})=>({...card,build:async v=>nativeModel(await card.build(v))}));
const yablokovaShellCards:GalleryBuilder[]=yablokovaHousingStrip.map(({card})=>({...card,build:v=>nativeModel(card.build(v))}));
const yablokovaSixCard:GalleryBuilder={...yablokovaSix.card,build:v=>{
 const model=yablokovaSix.card.build(v);
 return nativeModel({...model,facts:{...model.facts,sourceGroup:yablokovaSixSource.id}});
}};
import {artemyevskayaPublicShell} from "./perm/kondratovo/chunks/15-21492-9901/artemyevskaya-public-shell";
import {artemyevskayaClinic} from "./perm/kondratovo/chunks/15-21492-9901/artemyevskaya-clinic";
const artemyevskayaClinicCard:GalleryBuilder={...artemyevskayaClinic.card,build:async v=>nativeModel(await artemyevskayaClinic.card.build(v))};
const artemyevskayaShellCard:GalleryBuilder={...artemyevskayaPublicShell.card,build:async v=>nativeModel(await artemyevskayaPublicShell.card.build(v))};
const yablokovaFourCard:GalleryBuilder={...yablokovaFour.card,build:v=>nativeModel(yablokovaFour.card.build(v))};
const westernCourtCard=observedCard("perm-kondratovo-sportground-1478183","Кондратово: площадка Садового кольца","Пермь / Кондратово / Спортивные площадки","Исходный контур, низкое ограждение, наблюдавшийся щит и сохранившаяся разметка.",lod=>{
 const s=new Survey(lod),facts=drawSadovoeCourt(s,areaTiles),model=s.model(facts);
 return nativeModel({...model,meshes:model.meshes.map(g=>({...g,positions:g.positions.map((p,i)=>i%3===0?p+185:i%3===2?p+128:p)}))});
});
/** A separately inspected world-space building still has the same handedness as the
 * street. Handcrafted centred sign/tree object demos have their own native frame. */
const cards:GalleryBuilder[]=featureCards.map(card=>({...card,build:async values=>{
 const model=await card.build(values);
 return (model.facts?.["sourceGroup"]!==undefined||card.category.endsWith("/ Дома")||card.category.endsWith("/ Здания"))?nativeModel(model):model;
}}));
import {drawBulkDistrictOwners} from "./perm/kondratovo/chunks/district-bulk-expansion";
const baseStreet=streetCard(buildDistrictDressing,buildRegionalContext);
const fullGeometryLimit=64*1024*1024;
type FacadeLod=Survey["lod"];
// The live worker owns only a small LRU of the successful tier, never a
// model, texture or transferred ArrayBuffer. A refreshed worker starts cold.
const fullPreviewTiers=new Map<string,FacadeLod>();
const fullPreviewTierCapacity=8;
function fullPreviewRecipe(values:GalleryValues):string|undefined{
 const fields=Object.entries(values);
 if(fields.some(([,v])=>typeof v==="number"&&!Number.isFinite(v)))return undefined;
 const key=JSON.stringify(fields.sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>[k,typeof v,Object.is(v,-0)?"-0":v]));
 return key.length<=2048?key:undefined;
}
function rememberFullPreviewTier(key:string|undefined,lod:FacadeLod){
 if(key===undefined)return;
 fullPreviewTiers.delete(key);
 fullPreviewTiers.set(key,lod);
 if(fullPreviewTiers.size>fullPreviewTierCapacity)fullPreviewTiers.delete(fullPreviewTiers.keys().next().value!);
}
/** Match Gallery's byte accounting, including shared surface maps and rig
 * backing allocations. Never change its validation limits. */
function fullGeometryBytes(model:GalleryModel):number{
 const maps=new GallerySurfaceMapBudget();
 let bytes=0;
 for(const m of model.meshes)bytes+=m.positions.byteLength+m.indices.byteLength+(m.normals?.byteLength??0)
  +(m.flow?.byteLength??0)+maps.bytes(m.surfaceMap,m.positions.length/3);
 for(const b of rigBuffers(model.rig,model.meshes,Number.MAX_SAFE_INTEGER))bytes+=b.byteLength;
 return bytes;
}
const districtCard:GalleryBuilder={...baseStreet,build:async values=>{
  const showArchiveShells=values.heightMode!=="archive"&&values.archiveBuildings!=="off";
  if(!showArchiveShells)return baseStreet.build(values);
  const jobs=draftJobs(areaTiles,draftOwners,promotedGroups);
  const excluded=new Set(jobs.map(x=>x.source.id));
  const lod=values.lod==="near"||values.lod==="far"?values.lod:"mid";
  const cold:readonly FacadeLod[]=lod==="near"?["near","mid","far"]:lod==="mid"?["mid","far"]:["far"];
  const key=fullPreviewRecipe(values),remembered=key===undefined?undefined:fullPreviewTiers.get(key);
  // Revalidate the remembered result. If it no longer fits, preserve the
  // canonical ordinary sequence for all other tiers, finest first.
  const trials=remembered!==undefined&&cold.includes(remembered)?[remembered,...cold.filter(v=>v!==remembered)]:cold;
  const attempts=[] as {lod:FacadeLod;bytes:number}[];
  for(const schematic of trials){
   const draft=new Survey(lod,schematic),bulk=new Survey(lod,schematic);
   const [,bulkOwners]=await Promise.all([drawDraftJobs(jobs,draft,"panorama"),drawBulkDistrictOwners(bulk)]);
   const withDraft=streetCard(buildDistrictDressing,v=>{
     const region=buildRegionalContext(v,excluded,schematic);
     return {...region,meshes:[...region.meshes,...draft.model().meshes,...bulk.model().meshes],facts:{...region.facts,provisionalBuildingGroups:jobs.length,schematicBaseGroups:jobs.filter(job=>job.owner.base).length,bulkExpansionSourceOwners:bulkOwners}};
   });
   const model=await withDraft.build(values);
   const rawBytes=fullGeometryBytes(model);
   // Preserve the established schematic-tier policy. Compact only the chosen
   // payload, or use exact indexing to rescue the unavoidable final Far tier.
   // Redundant rejected Near/Mid batches are never scanned a second time.
   const optimize=(rawBytes<=fullGeometryLimit && rawBytes>=48*1024*1024) ||
     (rawBytes>fullGeometryLimit && schematic==="far");
   const delivery=optimize?compactFullCity(model):model;
   const bytes=delivery===model?rawBytes:fullGeometryBytes(delivery);
   attempts.push({lod:schematic,bytes});
   if(bytes<=fullGeometryLimit){
    rememberFullPreviewTier(key,schematic);
    return {...delivery,facts:{...delivery.facts,"Schematic facade detail":schematic,
     "Full preview bytes":bytes,"Full preview unindexed bytes":rawBytes,
     "Full preview budget trials":attempts.map(v=>v.lod+":"+v.bytes).join(", ")}};
   }
   if(schematic===remembered&&key!==undefined)fullPreviewTiers.delete(key);
  }
  throw Error("Full district still exceeds the Gallery geometry budget at schematic Far; enable game chunks.");
}};
export default stagedGallery([districtCard,...cards,artemyevskayaShellCard,artemyevskayaClinicCard,yablokovaFourCard,yablokovaSixCard,...yablokovaShellCards,...northwesternShellCards,...eastMidShellCards,...northwestArchiveCards,...sourceCards,...draftCards,...roadInspectionCards,...southCentralRoadCards,kamaVergeSpanCard,groundStudyCard,scMemorialCard,northwestSportgroundCard("477258"),northwestSportgroundCard("477260"),northwestSportgroundCard("464340"),westernCourtCard,northwestPlaygroundCard("209585"),northwestPlaygroundCard("209586")],
  {profile:"landscape",floor:"none",sky:"day"});
