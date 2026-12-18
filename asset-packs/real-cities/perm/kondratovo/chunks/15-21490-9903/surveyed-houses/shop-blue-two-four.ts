import source from "./shop-blue-two-four.json";
import type {ReviewedWall} from "../../../construction/surveyed-house";
import {publicShop,fascia,showcase,shelter} from "../../../construction/public-shop";
import {bank,field} from "../../../construction/registered-openings";

function front(w:ReviewedWall):number|undefined{
 if(w.edgeIndex!==2)return 0;
 field(w,"whiteCoarseStucco","chalk",0,w.length,w.plinth,w.h);
 fascia(w,"oldBlueShopFascia","blue",.12,w.length-.12,.26);
 field(w,"narrowSignPanel","skyGlass",w.length*.18,w.length*.81,w.h-.59,w.h-.29,.075);
 const x=w.length*.51;
 shelter(w,"entranceWeatherLip",x,2.28,1.02,"darkBlue");
 return showcase(w,"narrowCentralDisplay",x,1.67,2,"baseGray")+
  bank(w,{id:"shortSquareLight",centre:1.49,width:1.14,centreY:1.78,height:.81,panes:1,glass:["smokeGlass"]});
}
export const shopBlueTwoFour=publicShop(source,"торговый павильон 2/4",{
 description:"Небольшой белый павильон с синей полосой и коротким козырьком. Южная сторона подтверждена двумя ракурсами, за деревьями отделка нейтральная.",
 unobserved:{family:"plain",wall:"chalk",detail:"baseGray",bayM:6},
 fronts:{},floors:()=>1,streetPlinth:"baseGray",
 sightings:["1408426362_649006256_23_1691910928","1408424781_649006122_23_1691910924"],
 limitedFrontage:true,buildObservedWall:front,
});
