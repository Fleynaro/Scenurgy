import {groundStudyCard} from "./perm/kondratovo/terrain/two-shops-study";
import { stagedGallery,type GalleryBuilder } from "@scenurgy/asset-sdk";
import { sourceCards, streetCard } from "./perm/kondratovo/surfaces-gallery";
import { buildDistrictDressing, featureCards } from "./perm/kondratovo/features";
import {buildRegionalContext} from "./perm/kondratovo/area/district";
import { nativeModel } from "./perm/kondratovo/native-frame";
/** A separately inspected world-space building still has the same handedness as the
 * street. Handcrafted centred sign/tree object demos have their own native frame. */
const cards:GalleryBuilder[]=featureCards.map(card=>({...card,build:async values=>{
 const model=await card.build(values);
 return (model.facts?.["sourceGroup"]!==undefined||card.category.endsWith("/ Дома")||card.category.endsWith("/ Здания"))?nativeModel(model):model;
}}));
export default stagedGallery([streetCard(buildDistrictDressing,buildRegionalContext),...cards,...sourceCards,groundStudyCard],
  {profile:"landscape",floor:"none",sky:"day"});
