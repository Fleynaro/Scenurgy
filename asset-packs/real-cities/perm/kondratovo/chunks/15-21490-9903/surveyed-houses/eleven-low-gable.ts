import source from "./eleven-low-gable.json";
import {surveyedHouse,type HouseReview,type ReviewedWall} from "../../../construction/surveyed-house";
import {bank,field} from "../../../construction/registered-openings";

const MAIN="1580487894";
const WEST="1408421840_649032979_23_1759225486", NORTH="1408424996_649033259_23_1759225482";
const WEST2="1408418649_649032709_23_1759225491";
function facade(w:ReviewedWall):number|undefined{
  // Only the public upper front is apparent over vegetation. Attached mapped
  // wings receive a clean outer shell, not guessed entrances or interior bays.
  if(w.partId!==MAIN)return 0;
  if(w.edgeIndex!==2&&w.edgeIndex!==1)return;
  let n=0;
  field(w,"oldLimeWall","pale",0,w.length,w.plinth,w.h);
  if(w.edgeIndex===2){
    field(w,"enclosedPorchTimber","chalk",w.length*.24,w.length*.93,3.15,5.37,.037);
    n+=bank(w,{id:"woodenVeranda",centre:w.length*.59,centreY:4.29,width:w.length*.68,
       height:1.66,panes:9,depth:.23,glass:["curtain","glass3","smokeGlass"]});
    n+=bank(w,{id:"verandaEndLight",centre:w.length*.13,centreY:4.27,width:1.07,height:1.37,panes:2});
    for(const k of [.36,.72])
      n+=bank(w,{id:"plainLowerLight."+k,centre:w.length*k,centreY:2.18,width:1.13,height:1.13,panes:2});
  }else{
    field(w,"gableBoardBreak","pavement",0,w.length,5.87,6.53,.04);
    for(const k of [.24,.53,.80])
      n+=bank(w,{id:"timberBandedSide."+k,centre:w.length*k,centreY:4.31,width:1.03,height:1.18,panes:2});
  }
  return n;
}
const design:HouseReview={
  displayNote:"низкий дом со скатной крышей",
  description:"Низкий дом №11: серая скатная крыша, светлый верх и многосекционная веранда. Две стороны видны над зеленью; низ и хозяйственные части приблизительные, никаких точек прохода.",
  unobserved:{family:"plain",wall:"pale",detail:"pavement",bayM:3.62},
  fronts:{west:{family:"plain",wall:"pale",detail:"pavement",bayM:4.42}},
  sightings:[WEST,NORTH,WEST2],limitedFrontage:true,
  floors:part=>part.id===MAIN?2:1,
  // Relative profile from opposite public roof views. The archived 9m peak
  // is preserved; only the eaves are lowered to shape the observed slopes.
  photographedRoof:{[MAIN]:{sourceHeightM:9,eaveM:6.67,ridgeM:9,approximateRangeM:[7.5,10],
    across:[Math.sin(.080),Math.cos(.080)],material:"fadedZincRoof",stationIds:[WEST,NORTH]}},
  buildObservedWall:facade,
};
export const houseElevenLowGable=surveyedHouse(source,design);
