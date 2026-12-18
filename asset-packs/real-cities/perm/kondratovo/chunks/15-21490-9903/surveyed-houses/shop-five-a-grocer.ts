import source from "./shop-five-a-grocer.json";
import type {ReviewedWall,StudyHeightMode} from "../../../construction/surveyed-house";
import {publicShop,fascia,showcase,shelter} from "../../../construction/public-shop";
import {bank,field} from "../../../construction/registered-openings";
const A="1408423534_649010590_23_1759224133",B="1408429774_649011006_23_1759224125",C="1408429058_649019842_23_1759224332";

/** Retain the old comparison with the registered three-metre slab. */
function archiveFace(w:ReviewedWall):number|undefined{
 const L=w.length;
 if(w.edgeIndex!==2&&w.edgeIndex!==1)return 0;
 field(w,"creamShopWall","honey",0,L,w.plinth,w.h);
 field(w,"greenLowStucco","storefrontGreen",0,L,w.plinth,w.plinth+.35,.052);
 const broad=w.edgeIndex===2;
 fascia(w,"orangeEaveStrip","storeOrange",0,L,.20);
 if(!broad)return bank(w,{id:"waywardWindow",centre:L*.58,width:1.28,centreY:1.71,height:.93,panes:2});
 let n=0;
 const openings=[[3.71,1.19],[7.18,2.40],[11.05,1.16],[14.32,1.05],[18.12,2.08],[23.14,2.96],[28.78,2.33]] as const;
 for(const [i,[u,k]] of openings.entries()){
   n+=i>=4?showcase(w,"glazedBank."+i,u,k,i===5?4:2,i===6?"chalk":"frame"):
      bank(w,{id:"insetSquareShopWindow."+i,centre:u,width:k,centreY:1.87,height:1.06,panes:i===1?3:2});
 }
 shelter(w,"broadShelfCanopy",23.21,5.34,.91,"stone");
 field(w,"narrowOrangePier","storeOrange",16.62,17.27,w.plinth,w.h-.28,.056);
 field(w,"wideCreamCorner","chalk",30.0,L,w.plinth,w.h-.27,.057);
 return n;
}

/** Folded silver canopy above the short northwest strip. The roof skin
 * meets the real wall behind it, and the two public-facing posts reach
 * the ground from below the same sloping mesh.
 * @param w Unchanged northern source edge, in edge-local metres. */
function silverCanopy(w:ReviewedWall){
 const emit=w.projectedQuad;
 if(!emit)return;
 const [left,right]=[w.length*.013,w.length*.252],back=3.015,depth=1.27,front=2.79,face=.085;
 const local=(u:number,y:number,d:number)=>[u,y,d] as const;
 emit("northSilverHood.roof","publicSheetCanopy","fadedZincRoof",[
   local(left,back,.012),local(right,back,.012),local(right,front,depth),local(left,front,depth),
 ],"up");
 emit("northSilverHood.face","publicCanopyFascia","sill",[
   local(left,front-face,depth),local(right,front-face,depth),local(right,front,depth),local(left,front,depth),
 ],"out");
 emit("northSilverHood.soffit","publicCanopySoffit","panelConcrete",[
   local(left,back-face,.012),local(right,back-face,.012),local(right,front-face,depth),local(left,front-face,depth),
 ],"down");
 for(const [i,x] of [left+.36,right-.34].entries()){
   const d0=depth-.13,d1=depth-.038,u=x-.05,v=x+.05;
   // At the outer face of the steel post the top remains just above
   // the local soffit, not a few centimetres below or through the roof.
   const y=back+(front-back)*(d1-.012)/(depth-.012)-face+.019;
   for(const [j,[a,b,da,db]] of ([[u,v,d1,d1],[v,v,d1,d0],[v,u,d0,d0],[u,u,d0,d1]] as const).entries()){
     emit("northSilverHood.support."+i+"."+j,"publicCanopyPost","baseGray",
       [local(a,0,da),local(b,0,db),local(b,y,db),local(a,y,da)],j===0?"out":j===1?"right":j===2?"in":"left");
   }
 }
}

/** Colour and openings are limited to the public outside portions that
 * can actually be separated from nearby 5/1. In particular its windows
 * may not be copied through the occluding teal roof.
 * @param w One actual wall with its own local frame and LOD.
 * @param mode Independent archive or photographic presentation. */
function observedFace(w:ReviewedWall,mode:StudyHeightMode):number|undefined{
 if(mode==="archive")return archiveFace(w);
 const L=w.length;
 if(w.edgeIndex===3){
   // The short east end, recovered from both street directions, has the
   // sharp orange fascia over a low green field and isolated white sashes.
   w.rect("eastCreamFace","cladFacade","chalk",.010,L-.010,.34,3.015,.026);
   w.rect("eastGreenSkirt","paintedPlinth","storefrontGreen",.011,L-.011,.15,.69,.041);
   fascia(w,"orangeEaveStrip","storeOrange",.015,L-.015,.19);
   w.box("eastOrangeReturn","entranceFascia","storeOrange",L*.432,2.915,L*.838,.214,.30);
   let count=0;
   for(const [i,[q,width]] of ([[.086,1.22],[.327,1.52],[.752,1.18]] as const).entries()){
     const u=L*q;
     field(w,"eastPaleReveal."+i,"sill",u-width*.52-.065,u+width*.52+.065,1.13,2.56,.043);
     count+=bank(w,{id:"observedEastWhitePane."+i,centre:u,width,centreY:i===2?1.88:1.97,
       height:1.12,panes:i===1?3:2,glass:["curtain","glass3","smokeGlass"]});
   }
   return count;
 }
 if(w.edgeIndex===2){
   // In the northwest image, only this interrupted strip towards the
   // return is exposed above vehicles. The long body behind 5/1 stays blank.
   w.rect("shortNorthCreamFace","cladFacade","honey",.05,L*.43,.36,3.02,.024);
   w.rect("northLowGreenRibbon","paintedPlinth","storefrontGreen",.045,L*.43,.15,.59,.041);
   fascia(w,"faintOrangeEdge","storeOrange",L*.055,L*.42,.10);
   silverCanopy(w);
   let count=0;
   for(const [i,q] of [.325,.376].entries())
     count+=bank(w,{id:"observedNorthSmallSash."+i,centre:L*q,width:1.07,
       centreY:1.87,height:1.11,panes:2,glass:["smokeGlass","glass3"]});
   return count;
 }
 if(w.edgeIndex===1){
   // The closed, darker west return has an opaque green band; no locks,
   // signage, entry markers or detailed service doors are reconstructed.
   w.rect("westOchreFace","commercialWallStock","warmBand",.015,L-.015,.30,3.02,.029);
   w.rect("westOpaqueGreenField","paintedWallPanel","weatheredGreenRoof",L*.07,L*.85,.23,1.82,.047);
   fascia(w,"westDarkEave","fadedZincRoof",.024,L-.023,.16);
 }
 return 0;
}
export const shopFiveAGrocer=publicShop(source,"торговый 5А с оранжевой полосой",{
 description:"Отдельный павильон 5А: тёмная вальма, оранжевая полоса на восточном торце, зелёный низ и светлые окна. У частично открытого северного края стоит неглубокий серебристый навес.",
 unobserved:{family:"plain",wall:"warmBrick",detail:"storefrontGreen",bayM:5},fronts:{},floors:()=>1,
 sightings:[A,B,C],streetPlinth:"stone",
 facadeEvidence:"opposed public views of the east end; north strip and west return partly visible; teal 5/1 treated as an occluder",
 photographedRoof:{"105883540":{sourceHeightM:3,eaveM:3.12,ridgeM:7.24,
   approximateRangeM:[6.2,8.5],across:[Math.sin(.093),Math.cos(.093)],material:"weatheredAnthraciteRoof",
   stationIds:[A,B],dutchHip:{runM:7.20,at:"northward"}}},
 buildObservedWall:observedFace,
});
