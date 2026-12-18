import source from "./shop-five-one-hip.json";
import type {ReviewedWall,StudyHeightMode} from "../../../construction/surveyed-house";
import {publicShop,fascia,showcase,shelter,archedStoreCanopy} from "../../../construction/public-shop";
import {bank,field} from "../../../construction/registered-openings";

const A="1408426696_649010826_23_1759224129",B="1408429774_649011006_23_1759224125",C="1408423534_649010590_23_1759224133";
/** Preserve the earlier plate on the archive toggle. Only the visual survey
 * changes the ridge, storefront rhythm and curved hood. */
function archiveFace(w:ReviewedWall):number|undefined{
 const L=w.length;
 if(w.edgeIndex!==6&&w.edgeIndex!==5&&w.edgeIndex!==7)return 0;
 field(w,"beigeMasonry","warmBrick",0,L,w.plinth,w.h);
 fascia(w,"thinGreenDrip","weatheredGreenRoof",.025,L-.025,.12);
 let n=0;
 if(w.edgeIndex===6){
   for(const [i,u] of [2.4,5.2,7.6,10.6,13.1,19.1,21.8,24.6,27.7,30.2].entries())
     n+=bank(w,{id:"lowDiningLight."+i,centre:u,width:.91,centreY:1.73,height:1.24,panes:2});
   n+=showcase(w,"darkMiddleBank",16.39,2.14,2,"door");
   shelter(w,"shallowGreenCanopy",16.39,2.75,.94,"weatheredGreenRoof");
   for(const k of [14.95,17.80])
     w.box("entryCanopyUpright."+k,"publicShopCanopyPost","darkBlue",k,1.29,.129,2.58,.26);
 }else{
   for(const [i,t] of [.24,.52,.80].entries())
     n+=bank(w,{id:"smallerSideLight."+i,centre:t*L,width:1.02,centreY:1.75,height:1.20,panes:2});
 }
 return n;
}

/** The long north facade uses separate pale sash pockets and a centered
 * public front, with only the exposed upper side pieces carried around.
 * @param w One actual registered exterior edge, local metres.
 * @param mode Height viewpoint; no source or access record is modified. */
function front(w:ReviewedWall,mode:StudyHeightMode):number|undefined{
 if(mode==="archive")return archiveFace(w);
 const L=w.length;
 if(w.edgeIndex!==6&&w.edgeIndex!==5&&w.edgeIndex!==7)return 0;
 // The visible brick is carried down around a low coarse dark foundation,
 // not lost behind the standard full-height modern concrete plinth.
 w.rect("observedBrickSkin","sandLimeBrickWall","warmBrick",.008,L-.008,.34,w.h-.043,.018);
 w.rect("observedLowStoneBand","commercialPlinth","panelConcrete",.013,L-.013,.09,.34,.028);
 fascia(w,"thinGreenDrip","weatheredTealRoof",.025,L-.025,.10);
 let count=0;
 const panes=w.edgeIndex===6?[
   [.059,2.01,1.04],[.197,2.01,1.09],[.247,2.02,.98],[.340,2.00,1.06],[.416,1.94,1.05],
   [.638,2.01,1.09],[.736,2.01,1.04],[.848,2.02,.98],[.959,2.00,1.02],
 ]:w.edgeIndex===7?[[.258,2.10,.99],[.559,1.94,1.05]]:[[.746,2.07,1.06]];
 for(const [i,[q,y,width]] of panes.entries()){
   if(q===undefined||y===undefined||width===undefined)continue;
   const x=L*q;
   field(w,"paleSilicateReveal."+i,"chalk",x-width*.54-.054,x+width*.54+.054,y-.696,y+.697,.038);
   count+=bank(w,{id:(w.edgeIndex===6?"observedStreetSash.":"observedSideSash.")+i,
     centre:x,width,centreY:y,height:i%4===0?1.32:1.26,panes:2,
     surround:"sill",glass:["curtain","glass3","smokeGlass"]});
   if(w.lod!=="far")w.box("realAsymmetricSill."+i,"windowSill","sill",x,y-.681,width+.134,.051,.098);
 }
 if(w.edgeIndex===6){
   const x=L*.527;
   w.rect("publicDarkPortal","publicStorePortal","door",x-1.11,x+1.11,.15,2.62,.038);
   w.rect("glazedLeftPortal","opaquePublicSash","glass2",x-.94,x-.028,.30,2.41,.054);
   w.rect("glazedRightPortal","opaquePublicSash","smokeGlass",x+.025,x+.93,.30,2.41,.054);
   if(w.lod!=="far")w.box("doorStep","ordinaryPublicStoop","sill",x,.075,2.38,.150,.39);
   archedStoreCanopy(w,x,2.95,.87,.41,"shopCharcoal");
   count++;
 }
 return count;
}
export const shopFiveOneHip=publicShop(source,"торговый 5/1 с бирюзовой крышей",{
 description:"Протяжённый светлый кирпичный павильон под широкой бирюзовой вальмой. Отдельные оконные зоны, низкая кромка цоколя и тёмный неглубокий навес посередине видимого уличного фасада.",
 unobserved:{family:"plain",wall:"warmBrick",detail:"baseGray",bayM:5.2},
 fronts:{},floors:()=>1,streetPlinth:"baseGray",sightings:[A,B,C],
 facadeEvidence:"north public front and two partly readable returns; names, interiors, people and vehicles omitted",
 photographedRoof:{"105881347":{sourceHeightM:3,eaveM:3.13,ridgeM:8.08,
   approximateRangeM:[7.6,8.7],across:[Math.sin(.068),Math.cos(.068)],material:"weatheredTealRoof",
   stationIds:[A,B,C],dutchHip:{runM:6.35,at:"northward"},
   standingSeams:{pitchM:.91,halfWidthM:.015,riseM:.008,metal:"weatheredTealRoof"}}},
 buildObservedWall:front,
});
