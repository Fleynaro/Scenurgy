import source from "./shop-three-b-wood.json";
import type {ReviewedWall} from "../../../construction/surveyed-house";
import {publicShop,fascia,showcase,shelter} from "../../../construction/public-shop";
import {field} from "../../../construction/registered-openings";
const OUTER="3303643065", SMALL="1580621274";
function front(w:ReviewedWall):number|undefined{
 const L=w.length;
 if(w.partId===OUTER){
   field(w,"darkBoardSiding","darkBrick",0,L,w.plinth,w.h);
   fascia(w,"thinBlackCap","black",.035,L-.035,.16);
   if(w.edgeIndex===1||w.edgeIndex===2){
     for(let k=0;k<(w.lod==="far"?3:6);k++){
       const a=.27+k*(w.lod==="far"?.183:.09);
       field(w,"tallPaleBatton."+k,"warmBrick",a,a+.032,w.plinth,w.h-.19,.060);
     }
   }
   if(w.edgeIndex!==2)return 0;
   return showcase(w,"obliquePavilionDisplay",L*.68,L*.35,4,"door");
 }
 if(w.partId===SMALL&&w.edgeIndex===3){
   fascia(w,"shortPorchTrim","pavement",.033,L-.033,.21);
   shelter(w,"smallPavilionShoulder",L*.5,L*.78,.43,"darkBrick");
   return showcase(w,"northSmallDisplay",L*.50,L*.60,4,"frame");
 }
 return 0;
}
export const shopThreeBWood=publicShop(source,"павильоны 3Б с тёмной облицовкой",{
 description:"Два соседних архивных объёма 3Б: тёмно-коричневые панели, светлые узкие планки и несколько витрин. Скрытое устройство кровли не достраивалось по соседнему дому.",
 unobserved:{family:"plain",wall:"deepBrick",detail:"umber",bayM:5.3},fronts:{},floors:()=>1,
 sightings:["1408429774_649011006_23_1759224125","1408432053_649019977_23_1759224340","1408429058_649019842_23_1759224332"],
 flatRoofPigments:{[OUTER]:"roof",[SMALL]:"pavement"},limitedFrontage:true,buildObservedWall:front,
});
