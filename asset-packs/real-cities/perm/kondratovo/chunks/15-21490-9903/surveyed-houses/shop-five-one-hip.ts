import source from "./shop-five-one-hip.json";
import type {ReviewedWall} from "../../../construction/surveyed-house";
import {publicShop,fascia,showcase,shelter} from "../../../construction/public-shop";
import {bank,field} from "../../../construction/registered-openings";

const A="1408426696_649010826_23_1759224129",B="1408429774_649011006_23_1759224125",C="1408423534_649010590_23_1759224133";
function front(w:ReviewedWall):number|undefined{
 const L=w.length;
 if(w.edgeIndex!==6&&w.edgeIndex!==5&&w.edgeIndex!==7)return 0;
 field(w,"beigeMasonry","warmBrick",0,L,w.plinth,w.h);
 fascia(w,"thinGreenDrip","weatheredGreenRoof",.025,L-.025,.12);
 let n=0;
 if(w.edgeIndex===6){
   // The north facade shown in the panorama is deliberately a long row
   // of narrow brick openings, not a glass wall cut across four bays.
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
export const shopFiveOneHip=publicShop(source,"магазин 5/1 с зелёной кровлей",{
 description:"Бежевые стены и длинный ряд небольших окон под зелёной вальмовой крышей. Основной входной козырёк виден со стороны площади. Высота крыши оценочная; в архиве исходные 3 м.",
 unobserved:{family:"plain",wall:"warmBrick",detail:"baseGray",bayM:5.2},
 fronts:{},floors:()=>1, streetPlinth:"baseGray",sightings:[A,B,C],
 photographedRoof:{"105881347":{sourceHeightM:3,eaveM:3.13,ridgeM:7.43,
   approximateRangeM:[6.6,8.5], across:[Math.sin(.068),Math.cos(.068)],material:"weatheredGreenRoof",
   stationIds:[A,B,C],dutchHip:{runM:6.35,at:"northward"}}},
 buildObservedWall:front,
});
