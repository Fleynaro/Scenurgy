import source from "./shop-three-a-green.json";
import type {ReviewedWall} from "../../../construction/surveyed-house";
import {publicShop,fascia,showcase,shelter} from "../../../construction/public-shop";
import {bank,field} from "../../../construction/registered-openings";

function front(w:ReviewedWall):number|undefined{
 const e=w.edgeIndex,L=w.length;
 if(e===26){
   field(w,"westOfEntrancePanels","baseGray",0,L,w.plinth,w.h-.28);
   fascia(w,"shortGreyShopTrim","baseGray",0,L,.31);
   shelter(w,"deepParcelCanopy",L*.72,L*.54,1.21,"stone");
   return showcase(w,"deepShadowFrame",L*.68,L*.40,3,"black");
 }
 if(e===28||e===0||e===2){
   field(w,"slateShopPanels","panelConcrete",0,L,w.plinth,w.h-.31,.028);
   fascia(w,"greenPublicBand","storefrontGreen",0,L,.47);
   if(e===28){
     let n=0;
     // The photographed public elevation has discontinuous glass: the
     // larger dark wall panels remain opaque rather than changing use.
     const bays=[[.18,2.86],[.47,2.72],[.80,3.42]] as const;
     for(const [i,[u,k]] of bays.entries())
       n+=showcase(w,"greenBandDisplay."+i,u*L,k,i===2?5:3,"baseGray");
     for(const [i,u] of [.25,.67].entries())
       field(w,"wideBlankPier."+i,"baseGray",L*u,L*u+.86,w.plinth,w.h-.56,.061);
     return n;
   }
   return 0;
 }
 if([11,12,13,14].includes(e)){
   field(w,"serviceMasonry","baseGray",0,L,w.plinth,w.h-.09);
   fascia(w,"sheetRoofCoping","pavement",0,L,.16);
   return e===12?bank(w,{id:"highGlassOnly",centre:L*.67,width:1.31,centreY:2.27,height:.64,panes:2}):0;
 }
 return 0;
}
export const shopThreeAGreen=publicShop(source,"магазин 3А с зелёной полосой",{
 description:"Тёмно-серый торговый корпус с зелёным фризом, отдельными витринами и срезанными углами. Две исходные половины образуют один непрерывный контур, обратная стена спокойная.",
 unobserved:{family:"plain",wall:"baseGray",detail:"pavement",bayM:6.0},fronts:{},floors:()=>1,
 sightings:["1408436055_649011433_23_1759224116","1408429058_649019842_23_1759224332","1408432894_649011219_23_1759224121"],
 flatRoofPigments:{"105879489":"pavement"},streetPlinth:"stone",buildObservedWall:front,
});
