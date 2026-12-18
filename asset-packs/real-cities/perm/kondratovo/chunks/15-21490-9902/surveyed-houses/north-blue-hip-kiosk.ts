import source from "./north-blue-hip-kiosk.json";
import {ordinaryExterior} from "../../../construction/ordinary-exterior";
import {bank,field} from "../../../construction/registered-openings";
import type {ReviewedWall} from "../../../construction/surveyed-house";
const obs=["1408434087_648976354_23_1759222475","1408430192_648974322_23_1691908617","1408429261_648974782_23_1691908621"] as const;
function elevations(w:ReviewedWall):number{
 const L=w.length;
 field(w,"bluePaintedPanels","darkBlue",0,L,w.plinth,w.h);
 field(w,"lightEaveInset","sill",0,L,w.h-.11,w.h,.031);
 // A five-ish metre street end, not the similar flat-blue stock 46 m away.
 // The dark solid long return remains solid; do not repeat its three-sided glazing.
 if(L<5.4&&w.outward[0]>.72){
   field(w,"whitePublicGlazingFrame","chalk",L*.09,L*.64,.87,w.h-.15,.044);
   return bank(w,{id:"publicShortCornerWindow",centre:L*.375,width:L*.51,centreY:1.62,height:1.24,panes:3,apron:"sill"});
 }
 if(L>5.4&&w.outward[1]<-.7)return bank(w,{id:"quieterEndPane",centre:L*.76,width:1.39,centreY:1.58,height:1.2,panes:2});
 return 0;
}
export const northBlueHipKiosk=ordinaryExterior(source,"торговый павильон под вальмой",{
 description:"Отдельный синий павильон: вальмовая кровля, светлый карниз и короткая угловая группа окон видны в архивных уличных ракурсах. Это другой контур, чем у синего плоского павильона южнее. Подходы, вывеска и скрытые стороны не заявлены как точные.",
 unobserved:{family:"plain",wall:"darkBlue",detail:"sill",bayM:4.9},fronts:{},sightings:obs,floors:()=>1,
 limitedFrontage:true,facadeEvidence:"three public roof and upper cladding views; glazing only where visible",
 photographedRoof:{[source.group]:{sourceHeightM:3,eaveM:2.70,ridgeM:4.20,approximateRangeM:[3.7,4.8],
  across:[-Math.sin(.14),Math.cos(.14)],material:"weatheredGreenRoof",dutchHip:{runM:2.15,at:"northward"},stationIds:obs}},
 buildObservedWall:elevations,
});
