import source from "./three-continuous-east.json";
import {surveyedHouse,type HouseReview,type ReviewedWall} from "../../../construction/surveyed-house";
import {bank,field} from "../../../construction/registered-openings";
const Y=[2.25,4.94,7.69,10.43,13.12] as const;
function frontage(w:ReviewedWall):number|undefined{
  if(w.edgeIndex===30){
    // Projecting, full-height terrace stack confirmed on the short east face.
    // Metal/glass replacements differ from one dwelling level to the next.
    field(w,"plainEnd","panelConcrete",0,w.length,w.plinth,w.h);
    let count=0;
    for(const [i,y] of Y.entries())
      count+=bank(w,{id:"gableLoggia."+i,centre:5.85,width:5.56,centreY:y+.13,height:1.36,depth:.65,
        panes:i%2===0?8:6,apron:i===0||i===3?"baseGray":"chalk",surround:i===2?"umber":"frame",lowerPanelH:.68});
    return count;
  }
  if(w.outward[1]<.78||w.length<5.0)return;
  let count=0;
  const grouping=w.length>8.2?[.16,.43,.79]:[.27,.73];
  const levelProjection=[0,.38,.46,.52,.51];
  for(const [i,x] of grouping.entries())for(const [r,y] of Y.entries()){
    const loggia=(w.edgeIndex%4===3||w.edgeIndex%6===1)&&i===grouping.length-1&&r>0;
    count+=bank(w,{id:"courtBank."+i+"."+r,centre:w.length*x,width:loggia?2.64:1.42,centreY:y,height:1.31,
      depth:loggia?levelProjection[r]:0,panes:loggia?5:2,apron:loggia?(r%3===2?"pavement":"chalk"):undefined});
  }
  return count;
}
const design:HouseReview={
 displayNote:"белые лоджии",
 description:"Дом №3: светло-серый дом с белыми и разными по остеклению лоджиями на торце и длинном фасаде. След здания соединён из двух архивных листов, без стены на стыке.",
 unobserved:{family:"plain",wall:"pale",detail:"baseGray",bayM:3.45},
 fronts:{south:{family:"plain",wall:"warmBrick",detail:"stone",bayM:3.94},east:{family:"plain",wall:"panelConcrete",detail:"chalk",bayM:3.6}},
 sightings:["1408431391_649025984_23_1691909208","1408444317_649020606_23_1759224366"],
 streetPlinth:"baseGray",buildObservedWall:frontage,
};
export const houseThreeContinuousEast=surveyedHouse(source,design);
