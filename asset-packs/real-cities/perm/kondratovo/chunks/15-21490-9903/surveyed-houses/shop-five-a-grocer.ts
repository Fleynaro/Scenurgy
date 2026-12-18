import source from "./shop-five-a-grocer.json";
import type {ReviewedWall} from "../../../construction/surveyed-house";
import {publicShop,fascia,showcase,shelter} from "../../../construction/public-shop";
import {bank,field} from "../../../construction/registered-openings";
const A="1408423534_649010590_23_1759224133",B="1408429774_649011006_23_1759224125";
function front(w:ReviewedWall):number|undefined{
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
export const shopFiveAGrocer=publicShop(source,"магазин 5А с оранжевым карнизом",{
 description:"Соседний 5А: тёмная скатная кровля, охристая облицовка, оранжевый карниз и зелёный низ. Справа широкая группа витрин, слева небольшие окна. Внешний вид, без интерьера.",
 unobserved:{family:"plain",wall:"warmBrick",detail:"storefrontGreen",bayM:5},fronts:{},floors:()=>1,
 sightings:[A,B,"1408429058_649019842_23_1759224332"],streetPlinth:"stone",
 photographedRoof:{"105883540":{sourceHeightM:3,eaveM:3.12,ridgeM:7.24,
   approximateRangeM:[6.2,8.5],across:[Math.sin(.093),Math.cos(.093)],material:"roof",
   stationIds:[A,B],dutchHip:{runM:7.20,at:"northward"}}},
 buildObservedWall:front,
});
