import {groundStudyCard} from "./perm/kondratovo/terrain/two-shops-study";
import {scMemorialCard} from "./perm/kondratovo/chunks/15-21490-9903/drafts-south-central/streets/public-memorial";
import {northwestSportgroundCard} from "./perm/kondratovo/chunks/15-21490-9902/northwest-sportgrounds";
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
import {Survey} from "./construction/observed-model";
import { nativeModel } from "./perm/kondratovo/native-frame";
/** A separately inspected world-space building still has the same handedness as the
 * street. Handcrafted centred sign/tree object demos have their own native frame. */
const cards:GalleryBuilder[]=featureCards.map(card=>({...card,build:async values=>{
 const model=await card.build(values);
 return (model.facts?.["sourceGroup"]!==undefined||card.category.endsWith("/ Дома")||card.category.endsWith("/ Здания"))?nativeModel(model):model;
}}));
const baseStreet=streetCard(buildDistrictDressing,buildRegionalContext);
const districtCard:GalleryBuilder={...baseStreet,build:async values=>{
  const jobs=values.heightMode!=="archive"&&values.archiveBuildings!=="off"?draftJobs(areaTiles,draftOwners,promotedGroups):[];
  if(!jobs.length)return baseStreet.build(values);
  const draft=new Survey(values.lod==="near"||values.lod==="far"?values.lod:"mid");
  await drawDraftJobs(jobs,draft,"panorama");
  const excluded=new Set(jobs.map(x=>x.source.id));
  const withDraft=streetCard(buildDistrictDressing,v=>{
    const region=buildRegionalContext(v,excluded);
    return {...region,meshes:[...region.meshes,...draft.model().meshes],facts:{...region.facts,provisionalBuildingGroups:jobs.length}};
  });
  return withDraft.build(values);
}};
export default stagedGallery([districtCard,...cards,...sourceCards,...draftCards,...roadInspectionCards,...southCentralRoadCards,kamaVergeSpanCard,groundStudyCard,scMemorialCard,northwestSportgroundCard("477258"),northwestSportgroundCard("477260"),northwestSportgroundCard("464340")],
  {profile:"landscape",floor:"none",sky:"day"});
