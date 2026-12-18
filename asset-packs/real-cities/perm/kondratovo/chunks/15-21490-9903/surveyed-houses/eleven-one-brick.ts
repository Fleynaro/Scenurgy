import source from "./eleven-one-brick.json";
import {surveyedHouse,type HouseReview,type ReviewedWall} from "../../../construction/surveyed-house";
import {bank,field} from "../../../construction/registered-openings";
function facade(w:ReviewedWall):number|undefined{
  if(w.edgeIndex!==6&&w.edgeIndex!==7)return;
  let n=0;const L=w.length;
  field(w,"deepRedBody","russet",0,L,w.plinth,w.h);
  // The upper red wall shows a few isolated windows and a cold green metal
  // roof. The only clear picture does not settle the absolute roof shape.
  if(w.edgeIndex===6){
    for(const [i,x] of [.21,.53,.78].entries())
      n+=bank(w,{id:"plainBrickSash."+i,centre:L*x,width:i===1?1.47:1.26,centreY:3.90,height:1.41,panes:2});
  }else{
    n+=bank(w,{id:"mutedGableSash",centre:L*.72,width:1.34,centreY:3.86,height:1.31,panes:2});
  }
  field(w,"underEaveBand","darkBrick",0,L,w.h-.42,w.h,.046);
  return n;
}
const design:HouseReview={
  displayNote:"красный кирпич, зеленоватая кровля",
  description:"Дом №11/1 рядом с низким №11: красный кирпич и зелёный цвет видимого ската. Нижняя половина за растительностью и оградой; высота и форма пока архивные.",
  unobserved:{family:"plain",wall:"russet",detail:"warmBand",bayM:4.20},
  fronts:{},sightings:["1408421840_649032979_23_1759225486"], limitedFrontage:true,
  floors:()=>2, flatRoofPigments:{"1580487994":"weatheredGreenRoof"},buildObservedWall:facade,
};
export const houseElevenOneBrick=surveyedHouse(source,design);
