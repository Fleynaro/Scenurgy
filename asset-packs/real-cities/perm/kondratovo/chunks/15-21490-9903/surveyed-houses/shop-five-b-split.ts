import source from "./shop-five-b-split.json";
import {ordinaryExterior,drip} from "../../../construction/ordinary-exterior";
import {bank,field} from "../../../construction/registered-openings";
import type {ReviewedWall} from "../../../construction/surveyed-house";
const obs=["1408429058_649019842_23_1759224332","1408429774_649011006_23_1759224125","1408423534_649010590_23_1759224133"] as const;
function frontage(w:ReviewedWall):number{
 const L=w.length, inner=w.partId==="6963727854";
 drip(w,"thinCanopyCap",inner?"shopCharcoal":"sill",.14);
 field(w,"distinctWallColour",inner?"shopWalnut":"chalk",0,L,w.plinth,w.h);
 if(w.outward[1]<-.53||w.outward[0]<-.62&&L>6){
   const dark=inner?"shopCharcoal":"deepBrick", trim=inner?"faceGreen":"storeOrange";
   field(w,"faintShopLetterBoard",dark,L*.12,L*.91,2.34,2.81,.045);
   field(w,"plainSignEdge",trim,L*.20,L*.81,2.42,2.65,.057);
   if(inner){
     field(w,"mutedStem","creamSlat",L*.19,L*.23,w.plinth,2.60,.051);
     return bank(w,{id:"darkSplitPane",centre:L*.67,width:Math.min(3.05,L*.45),centreY:1.44,height:1.51,panes:2});
   }
   field(w,"ochreStile","storeOrange",L*.48,L*.55,w.plinth,2.29,.048);
   return bank(w,{id:"lightOpenPane",centre:L*.31,width:Math.min(2.65,L*.42),centreY:1.53,height:1.43,panes:2});
 }
 return 0;
}
export const fiveBStorefronts=ordinaryExterior(source,"торговый фасад 5Б",{
 description:"5Б: две низкие отдельные исходные части, светлая и тёмная торговые плоскости с разными глухими поясами. Высокую кровлю позади к ним не приписываем. Буквы неразличимы, поэтому вместо придуманной вывески показана цветная планка.",
 unobserved:{family:"plain",wall:"deepBrick",detail:"sill",bayM:5.2},fronts:{},sightings:obs,streetPlinth:"seamConcrete",floors:()=>1,
 limitedFrontage:true,facadeEvidence:"public commercial contrast on two volumes; no inferred lettering, roof or access",
 flatRoofPigments:{"6963727854":"shopCharcoal","6984235210":"pavement"},buildObservedWall:frontage,
});
