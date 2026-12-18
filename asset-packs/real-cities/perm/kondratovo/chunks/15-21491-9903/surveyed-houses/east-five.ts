import source from "./east-five.json";
import {Survey,type LOD} from "../../../../../construction/observed-model";
import type {HouseReview} from "../../../construction/surveyed-house";
import {eastResidence} from "./east-lod";
import {drawFiveObservedWall} from "./east-five-observed";
import {drawFiveObservedRelief} from "./east-five-relief";

/** Source group 105875239. The 123-edge source perimeter belongs to one
 * owner; the sweeping ribbons, single projections and portals are separate
 * interpretable facade details, not copies of a neighboring house. */
const profile:HouseReview={
  description:"Дом №5: пятиэтажный корпус с широкими светлыми галереями, отдельными лоджиями и орнаментом на белом верхнем поясе. Со стороны двора видна тёплая панельная отделка и широкие крытые входы. За деревьями и с обратной стороны отделка условная.",
  unobserved:{family:"plain",bayM:3.85,wall:"sill",detail:"chalk"},
  fronts:{},
  streetPlinth:"salmonPanel",
  floors:()=>5,
  sightings:["1408441711_649041478_23_1691909422","1408437469_649041961_23_1691909590","1408437326_649034360_23_1759225461"],
  facadeEvidence:"Street/yard projections, molding and porches reviewed across independent public stations; rear finish provisional",
  buildObservedWall:drawFiveObservedWall,
};
const building=eastResidence(source,profile);
export const houseEastFive={
  card:{...building.card,async build(v:Parameters<typeof building.card.build>[0]){
    const body=await building.card.build(v);
    if(v.heightMode==="archive")return body;
    const lod:LOD=v.lod==="far"?"far":v.lod==="mid"?"mid":"near",d=new Survey(lod);
    drawFiveObservedRelief(d,true);
    return {...body,meshes:[...body.meshes,...d.model().meshes]};
  }},
  place(d:Survey,mode:Parameters<typeof building.place>[1]="panorama"){
    const f=building.place(d,mode);
    if(mode==="panorama")drawFiveObservedRelief(d);
    return f;
  },
};
