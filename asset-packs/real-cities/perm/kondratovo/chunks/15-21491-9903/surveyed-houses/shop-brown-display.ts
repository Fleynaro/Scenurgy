import source from "./shop-brown-display.json";
import type {ReviewedWall} from "../../../construction/surveyed-house";
import {publicShop,fascia,showcase} from "../../../construction/public-shop";
import {field} from "../../../construction/registered-openings";
function front(w:ReviewedWall):number|undefined{
 const L=w.length,e=w.edgeIndex;
 if(e!==0&&e!==1)return 0;
 field(w,"deepCoffeePanel","deepBrick",0,L,w.plinth,w.h);
 if(e===0){
   fascia(w,"largeBrownAdvertisingRail","darkBrick",.016,L-.017,.54);
   for(const [i,u] of [.06,.92].entries())
     field(w,"redBrownCorner."+i,"russet",u*L-.052,u*L+.052,w.plinth,w.h-.58,.067);
   return showcase(w,"icedDisplay",L*.47,L*.69,3,"darkBrick");
 }
 field(w,"paleBoardPair","warmBrick",L*.07,L*.23,w.plinth,w.h-.31,.06);
 fascia(w,"shortServiceTrim","umber",0,L,.26);
 return 0;
}
export const shopBrownDisplay=publicShop(source,"малый коричневый павильон",{
 description:"Без номера в исходнике. Тёмный торговый фронт и узкое стекло; более длинные вывески соседних витрин не относятся к этому контуру и не перенесены.",
 unobserved:{family:"plain",wall:"deepBrick",detail:"darkBrick",bayM:4.5},fronts:{},floors:()=>1,
 sightings:["1408437726_649008962_23_1691909833","1408437744_649007896_23_1691909835"],
 flatRoofPigments:{"5065282076":"roof"},limitedFrontage:true,buildObservedWall:front,
});
