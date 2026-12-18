import source from "./shop-brown-corner-kiosk.json";
import type {ReviewedWall} from "../../../construction/surveyed-house";
import {publicShop,fascia,showcase} from "../../../construction/public-shop";
import {field} from "../../../construction/registered-openings";
function front(w:ReviewedWall):number|undefined{
 const L=w.length,e=w.edgeIndex;
 if(L<.9)return 0;
 field(w,"mutedBrownVerticalPanel","umber",0,L,w.plinth,w.h,.027);
 fascia(w,"squareBrownKioskTrim","darkBrick",0,L,.23);
 if(e===2)return showcase(w,"cornerUpperDisplay",L*.50,L*.76,3,"darkBrick");
 if(e===3)field(w,"quietCladdingPanel","deepBrick",L*.17,L*.61,w.plinth,w.h-.31,.059);
 return 0;
}
export const shopBrownCornerKiosk=publicShop(source,"угловой коричневый киоск",{
 description:"Без номера в исходнике. Коричневая версия киоска по более свежему кадру, отдельное угловое остекление и тёмный верх. Старый бело-жёлтый вариант теперь не виден.",
 unobserved:{family:"plain",wall:"umber",detail:"darkBrick",bayM:5},fronts:{},floors:()=>1,
 sightings:["1408436055_649011433_23_1759224116"],flatRoofPigments:{"4164977929":"roof"},
 limitedFrontage:true,buildObservedWall:front,
});
