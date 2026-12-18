import source from "./two-four-stepped.json";
import {reviewSteppedWestFront,steppedWestStreetWitnesses} from "./stepped-west-front";
import {surveyedHouse,type HouseReview,type ReviewedWall} from "../../../construction/surveyed-house";
import {bank,field} from "../../../construction/registered-openings";
import type {Ink} from "../../../../../construction/observed-model";

const MAIN="3908350440", caps=new Set(["6986036070","6986036170"]);
const accents:readonly Ink[]=["salmonPanel","chalk","mustardPanel","baseGray","bloom","warmBrick"];
function facade(w:ReviewedWall):number|undefined{
  const updated=reviewSteppedWestFront(w);
  if(updated!==undefined)return updated;
  const L=w.length,e=w.edgeIndex;
  if(caps.has(w.partId)){
    // Y24–30m corrections are finish layouts, not a new height datum.
    field(w,"roofPanelBand","salmonPanel",0,L,w.base+.19,w.h-.43);
    field(w,"neutralParapet","pale",0,L,w.h-.42,w.h,.050);
    if(w.outward[1]<-.7)field(w,"capClayLeft","warmBrick",0,L*.52,w.base+.28,w.h-.56,.053);
    return 0;
  }
  if(e!==19&&e!==18)return;
  const wings=e===18;
  field(w,"mainLightPanels","chalk",0,L,w.plinth,w.h);
  let n=0;
  const columns=wings?[.11,.24,.43,.62,.79,.91]:L>11?[.16,.45,.75]:[.25,.72];
  for(const [k,p] of columns.entries())for(let r=0;r<9;r++){
    const centre=L*p,y=2.22+r*2.81;
    if(r>=5&&(wings?k%3!==1:k%2===0)){
      const ink=accents[(e+k*4+r*3)%accents.length]!, side=L/(columns.length+1)*.44;
      field(w,"segmentedPatch."+k+"."+r,ink,centre-side,centre+side,y-1.27,y+1.26,.049);
    }
    const glassProjection=(wings?k===2||k===4:k===1)&&r>0;
    n+=bank(w,{id:"wingOpening."+k+"."+r,centre,centreY:y,width:glassProjection?2.57:1.36,
      height:1.29,panes:glassProjection?4:2,...(glassProjection?{depth:.36,apron:"pavement" as const}:{})});
  }
  if(wings)field(w,"strippedEave","warmBand",0,L,w.h-.35,w.h,.058);
  return n;
}
const design:HouseReview={
  displayNote:"цветные секции",
  description:"Дом 2/4: ступенчатый корпус с отдельными верхними секциями и цветными вставками над светлым фасадом. Читается верх и часть длинной стены; нижние и скрытые грани приблизительные.",
  unobserved:{family:"plain",wall:"chalk",detail:"baseGray",bayM:3.53},
  fronts:{west:{family:"pale-panel",wall:"pale",detail:"stone",bayM:3.51}},
  sightings:["1408449591_649016249_23_1759222386",...steppedWestStreetWitnesses],
  facadeEvidence:"Western panel banks and grey riser accents confirmed; rear sides and obstructed details remain draft.", limitedFrontage:true,
  streetPlinth:"pavement", raisedRoofParts:{"6986036070":MAIN,"6986036170":MAIN},buildObservedWall:facade,
};
export const houseTwoFourStepped=surveyedHouse(source,design);