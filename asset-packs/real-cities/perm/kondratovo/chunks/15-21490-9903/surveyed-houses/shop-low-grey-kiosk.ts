import source from "./shop-low-grey-kiosk.json";
import type {ReviewedWall} from "../../../construction/surveyed-house";
import {publicShop,fascia} from "../../../construction/public-shop";
import {field} from "../../../construction/registered-openings";

function front(w:ReviewedWall):number|undefined{
 const L=w.length,e=w.edgeIndex;
 if(![0,3,4,5].includes(e))return 0;
 field(w,"plainColdGreyPanelling","baseGray",0,L,w.plinth,w.h,.031);
 fascia(w,"thinSilverCoping","zinc",.021,L-.021,.10);
 if(e===3||e===0){
   const cut=e===3?[.08,.63]:[.12,.91];
   for(const [j,t] of cut.entries())
     field(w,"standingCornerTrim."+j,"zinc",t*L-.035,t*L+.035,w.plinth,w.h-.12,.058);
 }
 // Photos verify the edge panelling, not a public entrance in the shrub-hidden wall.
 return 0;
}
export const shopLowGreyKiosk=publicShop(source,"низкий серый киоск",{
 description:"Без номера в исходнике. Низкий серый металлический киоск с вертикальным швом и светлым верхним краем, стоит отдельно от зелёного магазина. Нижняя сторона закрыта растительностью.",
 unobserved:{family:"plain",wall:"baseGray",detail:"pavement",bayM:5},fronts:{},floors:()=>1,streetPlinth:"pavement",
 sightings:["1408436055_649011433_23_1759224116","1408432894_649011219_23_1759224121"],
 flatRoofPigments:{"6546942802":"fadedZincRoof"},limitedFrontage:true,buildObservedWall:front,
});
