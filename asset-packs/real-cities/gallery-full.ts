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
import {kufoninaNorthCrossPageCards} from "./perm/kondratovo/chunks/15-21493-9899/kufonina-north-crosspage-homes";
import {podlesnayaNorthPanelCards} from "./perm/kondratovo/chunks/15-21493-9899/podlesnaya-north-paired-panels";
import {podlesnayaLongSouthCards} from "./perm/kondratovo/chunks/15-21493-9899/podlesnaya-long-south-front";
import {podlesnayaWestCards} from "./perm/kondratovo/chunks/15-21493-9899/podlesnaya-west-residence-public";
import {greyPanelCards} from "./perm/kondratovo/chunks/15-21493-9899/podlesnaya-paired-grey-west";
import {vodoprovodnayaFrontageCards} from "./perm/kondratovo/chunks/15-21491-9902/vodoprovodnaya-frontage";
import {vodoprovodnayaBrickFrontCards} from "./perm/kondratovo/chunks/15-21491-9902/vodoprovodnaya-brick-front";
import {lowerVodoprovodnayaCourtCards} from "./perm/kondratovo/chunks/15-21491-9902/lower-vodoprovodnaya-court";
import {vodoprovodnayaEndFrontCards} from "./perm/kondratovo/chunks/15-21491-9902/vodoprovodnaya-end-front";
import {lowerVodoprovodnayaServiceFrontCards} from "./perm/kondratovo/chunks/15-21491-9902/lower-vodoprovodnaya-service-front";
import {lowerSlobodskayaCards} from "./perm/kondratovo/chunks/15-21491-9902/lower-slobodskaya-fronts";
import {lowerVodoprovodnayaGreenFrontCards} from "./perm/kondratovo/chunks/15-21491-9902/lower-vodoprovodnaya-green-front";
import {kamskayaWestInnerCourtCards} from "./perm/kondratovo/chunks/15-21491-9902/kamskaya-west-inner-court";
import {eastCabinLinkCards} from "./perm/kondratovo/chunks/15-21491-9901/east-cabin-link";
const vodoprovodnayaCards:GalleryBuilder[]=([...vodoprovodnayaFrontageCards,...vodoprovodnayaBrickFrontCards,...vodoprovodnayaEndFrontCards,...lowerVodoprovodnayaCourtCards,...lowerVodoprovodnayaServiceFrontCards,...lowerSlobodskayaCards,...lowerVodoprovodnayaGreenFrontCards,...kamskayaWestInnerCourtCards,...eastCabinLinkCards]).map(card=>({...card,build:async values=>nativeModel(await card.build(values))}));
import {industrialFrontageCards} from "./perm/kondratovo/chunks/15-21491-9901/vodoprovodnaya-industrial";
const industrialCards:GalleryBuilder[]=industrialFrontageCards.map(card=>({...card,build:async values=>nativeModel(await card.build(values))}));
const northwestArchiveCards:GalleryBuilder[]=northwestHousingCards.map(card=>({...card,build:async v=>nativeModel(await card.build(v))}));
const kufoninaNorthCards:GalleryBuilder[]=kufoninaNorthCrossPageCards.map(card=>({...card,build:async v=>nativeModel(await card.build(v))}));
const podlesnayaNorthCards:GalleryBuilder[]=podlesnayaNorthPanelCards.map(card=>({...card,build:async v=>nativeModel(await card.build(v))}));
const podlesnayaLongCards:GalleryBuilder[]=podlesnayaLongSouthCards.map(card=>({...card,build:async v=>nativeModel(await card.build(v))}));
const podlesnayaWestGalleryCards:GalleryBuilder[]=podlesnayaWestCards.map(card=>({...card,build:async v=>nativeModel(await card.build(v))}));
const podlesnayaGreyPanelCards:GalleryBuilder[]=greyPanelCards.map(card=>({...card,build:async v=>nativeModel(await card.build(v))}));
const eastMidShellCards:GalleryBuilder[]=eastMidDistrictCards.map(card=>({...card,build:async v=>nativeModel(await card.build(v))}));
import {naberezhnayaHouses} from "./perm/kondratovo/chunks/15-21491-9903/naberezhnaya";
import {naberezhnayaEastBlockHouses} from "./perm/kondratovo/chunks/15-21491-9902/naberezhnaya-east-block";
import {naberezhnayaWestLinkHouses} from "./perm/kondratovo/chunks/15-21491-9902/naberezhnaya-west-link";
import {northNaberezhnayaHouses} from "./perm/kondratovo/chunks/15-21491-9902/naberezhnaya-north";
import {eastShkolnayaCourtApproachCards} from "./perm/kondratovo/chunks/15-21492-9901/east-shkolnaya-court-approach";
import {eastResidentialCards} from "./perm/kondratovo/chunks/15-21493-9900/northeast-mulyanka-east-residential";
import {yablokovaNorthForkCards} from "./perm/kondratovo/chunks/15-21492-9899/northeast-yablokova-north-fork";
import {northBoundaryArchiveCards,northCorridorCards} from "./perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-boundary-extension";
import {vodOpenVergeCards} from "./perm/kondratovo/chunks/15-21491-9902/vodoprovodnaya-open-verge";
import {vodNabFootwayCards} from "./perm/kondratovo/chunks/15-21491-9902/naberezhnaya-vodoprovodnaya-footway";
import {podlesnayaEastCourtCards} from "./perm/kondratovo/chunks/15-21493-9900/podlesnaya-east-court";
import {podlesnayaNorthServicesCards} from "./perm/kondratovo/chunks/15-21493-9900/podlesnaya-north-services";
import {podlesnayaResidentialSpurCards} from "./perm/kondratovo/chunks/15-21493-9900/podlesnaya-residential-spur";
import {podlesnayaForestAccessCards} from "./perm/kondratovo/chunks/15-21493-9900/podlesnaya-forest-access";
import {vodVisibleNeighborsCards} from "./perm/kondratovo/chunks/15-21491-9902/vodoprovodnaya-visible-neighbors";
import {vodLowerVisibleCards} from "./perm/kondratovo/chunks/15-21491-9902/vodoprovodnaya-lower-visible-front";
import {upperMulyanskaTowerCourtCards} from "./perm/kondratovo/chunks/15-21493-9900/upper-mulyanska-tower-court";
import {upperMulyanskaPublicCornerCards} from "./perm/kondratovo/chunks/15-21493-9900/upper-mulyanska-public-corner";
import {secondMulyanskaNorthSideApproachCards} from "./perm/kondratovo/chunks/15-21493-9900/second-mulyanska-north-side-approach";
import {vstrechnayaMulyanskaBlockCards} from "./perm/kondratovo/chunks/15-21493-9900/vstrechnaya-mulyanska-block";
import {vstrechnayaNorthForestCards} from "./perm/kondratovo/chunks/15-21493-9901/vstrechnaya-north-forest";
import {vstrechnayaForestEdgeCards} from "./perm/kondratovo/chunks/15-21493-9902/vstrechnaya-forest-edge";
import {southeastLeisurePavilionsCards} from "./perm/kondratovo/chunks/15-21492-9902/southeast-leisure-pavilions";
import {eastFootpathCourtsCards} from "./perm/kondratovo/chunks/15-21492-9901/east-footpath-courts";
const naberezhnayaCards:GalleryBuilder[]=[...Object.values(naberezhnayaHouses),...Object.values(northNaberezhnayaHouses),...Object.values(naberezhnayaWestLinkHouses),...Object.values(naberezhnayaEastBlockHouses),...[...eastFootpathCourtsCards,...eastShkolnayaCourtApproachCards,...northBoundaryArchiveCards,...northCorridorCards,...eastResidentialCards,...yablokovaNorthForkCards,...southeastLeisurePavilionsCards,...vstrechnayaForestEdgeCards,...vstrechnayaNorthForestCards,...vstrechnayaMulyanskaBlockCards,...upperMulyanskaTowerCourtCards,...upperMulyanskaPublicCornerCards,...secondMulyanskaNorthSideApproachCards,...podlesnayaEastCourtCards,...podlesnayaNorthServicesCards,...podlesnayaResidentialSpurCards,...podlesnayaForestAccessCards,...vodVisibleNeighborsCards,...vodLowerVisibleCards,...vodNabFootwayCards,...vodOpenVergeCards].map(card=>({card}))].map(({card})=>({...card,build:v=>nativeModel(card.build(v))}));
const northwesternShellCards:GalleryBuilder[]=northwestRowHomes.map(({card})=>({...card,build:async v=>nativeModel(await card.build(v))}));
const yablokovaShellCards:GalleryBuilder[]=yablokovaHousingStrip.map(({card})=>({...card,build:v=>nativeModel(card.build(v))}));
const yablokovaSixCard:GalleryBuilder={...yablokovaSix.card,build:v=>{
 const model=yablokovaSix.card.build(v);
 return nativeModel({...model,facts:{...model.facts,sourceGroup:yablokovaSixSource.id}});
}};
import {artemyevskayaPublicShell} from "./perm/kondratovo/chunks/15-21492-9901/artemyevskaya-public-shell";
import {artemyevskayaClinic} from "./perm/kondratovo/chunks/15-21492-9901/artemyevskaya-clinic";
const artemyevskayaClinicCard:GalleryBuilder={...artemyevskayaClinic.card,build:async v=>nativeModel(await artemyevskayaClinic.card.build(v))};
import {public4071072825} from "./perm/kondratovo/chunks/15-21492-9901/observed-public-4071072825";
const shkolnayaPublicCard:GalleryBuilder={...public4071072825.card,build:async values=>nativeModel(await public4071072825.card.build(values))};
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
type FullPreviewTier=Readonly<{geometry:FacadeLod;schematic:FacadeLod}>;
type FullPreviewAttempt=FullPreviewTier&Readonly<{bytes:number}>;
const finestToCoarsest=["near","mid","far"] as const;
const geometryLod=(values:GalleryValues):FacadeLod=>values.lod==="near"||values.lod==="far"?values.lod:"mid";
const sameTier=(a:FullPreviewTier,b:FullPreviewTier)=>a.geometry===b.geometry&&a.schematic===b.schematic;

// The live worker owns only a small LRU of the successful pair, never a
// model, texture or transferred ArrayBuffer. A refreshed worker starts cold.
const fullPreviewTiers=new Map<string,FullPreviewTier>();
const fullPreviewTierCapacity=8;
function fullPreviewRecipe(values:GalleryValues):string|undefined{
 const fields=Object.entries(values);
 if(fields.some(([,v])=>typeof v==="number"&&!Number.isFinite(v)))return undefined;
 const key=JSON.stringify(fields.sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>[k,typeof v,Object.is(v,-0)?"-0":v]));
 return key.length<=2048?key:undefined;
}
function rememberFullPreviewTier(key:string|undefined,tier:FullPreviewTier){
 if(key===undefined)return;
 fullPreviewTiers.delete(key);
 fullPreviewTiers.set(key,tier);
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

/**
 * Whole-district, non-streaming budget selection. Keep the requested geometry
 * through the established schematic passes and exact compaction before trying
 * the complete district one LOD lower. A builder or buffer-measurement error is
 * not a budget receipt; its error propagates without trying another tier.
 */
export async function buildBudgetedFullDistrict(
 requested:FacadeLod,
 build:(tier:FullPreviewTier)=>GalleryModel|Promise<GalleryModel>,
 options:Readonly<{budget?:number;schematic?:boolean;preferred?:FullPreviewTier}>={},
):Promise<{model:GalleryModel;tier:FullPreviewTier}>{
 const limit=Math.min(options.budget??fullGeometryLimit,fullGeometryLimit);
 if(!Number.isSafeInteger(limit)||limit<=0)throw new RangeError("Invalid full district preview budget.");
 const schematic=options.schematic!==false;
 const cold=finestToCoarsest.slice(finestToCoarsest.indexOf(requested)).flatMap(geometry=>
  (schematic?finestToCoarsest.slice(finestToCoarsest.indexOf(geometry)):[geometry]).map(level=>({geometry,schematic:level})));
 const preferred=options.preferred;
 const trials=preferred&&cold.some(t=>sameTier(t,preferred))?[preferred,...cold.filter(t=>!sameTier(t,preferred))]:cold;
 const attempts:FullPreviewAttempt[]=[];
 for(const tier of trials){
  const model=await build(tier),rawBytes=fullGeometryBytes(model);
  // Preserve the established schematic policy and avoid scanning rejected
  // drafts twice. Exact indexing still gets a last chance at every true LOD.
  const finalSchematic=!schematic||tier.schematic==="far";
  const optimize=(rawBytes<=limit&&rawBytes>=48*1024*1024)||(rawBytes>limit&&finalSchematic);
  const delivery=optimize?compactFullCity(model):model;
  const bytes=delivery===model?rawBytes:fullGeometryBytes(delivery);
  attempts.push({...tier,bytes});
  if(bytes<=limit)return {tier,model:{...delivery,facts:{...delivery.facts,
   ...(schematic?{"Schematic facade detail":tier.schematic}:{}),
   "Full preview requested LOD":requested,"Full preview delivered LOD":tier.geometry,
   "Full preview LOD fallback":requested===tier.geometry?"none":"geometry budget ("+requested+" → "+tier.geometry+")",
   "Full preview bytes":bytes,"Full preview unindexed bytes":rawBytes,
   "Full preview budget trials":attempts.map(v=>v.schematic+":"+v.bytes).join(", "),
   "Full preview geometry trials":attempts.map(v=>v.geometry+"/"+v.schematic+":"+v.bytes).join(", "),
  }}};
 }
 throw Error("Full district still exceeds the Gallery geometry budget at geometry Far; enable game chunks.");
}
const districtCard:GalleryBuilder={...baseStreet,build:async values=>{
 const showArchiveShells=values.heightMode!=="archive"&&values.archiveBuildings!=="off";
 const key=fullPreviewRecipe(values),preferred=key===undefined?undefined:fullPreviewTiers.get(key);
 const jobs=showArchiveShells?draftJobs(areaTiles,draftOwners,promotedGroups):[];
 const excluded=new Set(jobs.map(x=>x.source.id));
 const schematicBaseGroups=jobs.filter(job=>job.owner.base).length;
 const result=await buildBudgetedFullDistrict(geometryLod(values),async ({geometry,schematic})=>{
  const effective={...values,lod:geometry};
  if(!showArchiveShells)return baseStreet.build(effective);
  const draft=new Survey(geometry,schematic),bulk=new Survey(geometry,schematic);
  const [,bulkOwners]=await Promise.all([drawDraftJobs(jobs,draft,"panorama"),drawBulkDistrictOwners(bulk)]);
  const withDraft=streetCard(buildDistrictDressing,v=>{
   const region=buildRegionalContext(v,excluded,schematic);
   return {...region,meshes:[...region.meshes,...draft.model().meshes,...bulk.model().meshes],facts:{...region.facts,provisionalBuildingGroups:jobs.length,schematicBaseGroups,bulkExpansionSourceOwners:bulkOwners}};
  });
  return withDraft.build(effective);
 },{schematic:showArchiveShells,...(preferred?{preferred}:{})});
 rememberFullPreviewTier(key,result.tier);
 return result.model;
}};

export default stagedGallery([districtCard,...cards,shkolnayaPublicCard,artemyevskayaShellCard,artemyevskayaClinicCard,yablokovaFourCard,yablokovaSixCard,...yablokovaShellCards,...vodoprovodnayaCards,...industrialCards,...naberezhnayaCards,...northwesternShellCards,...eastMidShellCards,...northwestArchiveCards,...kufoninaNorthCards,...podlesnayaNorthCards,...podlesnayaLongCards,...podlesnayaWestGalleryCards,...podlesnayaGreyPanelCards,...sourceCards,...draftCards,...roadInspectionCards,...southCentralRoadCards,kamaVergeSpanCard,groundStudyCard,scMemorialCard,northwestSportgroundCard("477258"),northwestSportgroundCard("477260"),northwestSportgroundCard("464340"),westernCourtCard,northwestPlaygroundCard("209585"),northwestPlaygroundCard("209586")],
  {profile:"landscape",floor:"none",sky:"day"});
