import source from "./north-grey-low-brick.json";
import type {ReviewedWall} from "../../../construction/surveyed-house";
import {ordinaryExterior,drip} from "../../../construction/ordinary-exterior";
import {field} from "../../../construction/registered-openings";

function facade(w:ReviewedWall):number{
  drip(w,"narrowGrayCornice","fadedZincRoof");
  field(w,"graySilicateWall","pale",0,w.length,w.plinth,w.h-.08);
  // Only a soft paint field visible on masonry. Signs, fittings and any
  // equipment or access metadata are neither copied nor simulated.
  if(w.edgeIndex===1)
    field(w,"softBluePaintAging","baseGray",.62,w.length*.80,1.05,2.32,.034);
  return 0;
}
export const northGreyLowBrick=ordinaryExterior(source,"низкий светло-кирпичный объём",{
 description:"Невысокая прямоугольная кирпичная постройка с серым верхним краем. Обычные наружные поверхности без оборудования, механизмов и точек доступа.",
 unobserved:{family:"plain",wall:"pale",detail:"baseGray",bayM:5},fronts:{},floors:()=>1,
 sightings:["1408419037_648997487_23_1759224001","1408425181_648998026_23_1759224017"],
 flatRoofPigments:{"1580615934":"roof"},streetPlinth:"baseGray",limitedFrontage:true,
 buildObservedWall:facade,
});
