import source from "./two-crossroads.json";
import {surveyedHouse,type HouseReview,type ReviewedWall} from "../../../construction/surveyed-house";
import {bank,field} from "../../../construction/registered-openings";

const HOUSE="105871020", SHOP="1580619074";
function frontage(w:ReviewedWall):number|undefined{
  let n=0;
  if(w.partId===SHOP){
    // The attached, cartographically separate low retail wing. Only a
    // generic exterior texture treatment on unseen elevations.
    if(w.outward[0]<.7||w.length<9)return;
    field(w,"retailMasonry","baseGray",0,w.length,w.plinth,w.h);
    field(w,"retailCoping","warmBand",0,w.length,w.h-.52,w.h,.046);
    for(const x of [.20,.50,.80])
      n+=bank(w,{id:"publicGlass."+x,centre:x*w.length,width:w.length*.23,centreY:2.31,height:1.62,panes:3});
    for(const x of [.19,.40,.61,.82])
      n+=bank(w,{id:"upperGlass."+x,centre:x*w.length,width:1.44,centreY:5.85,height:1.39,panes:2});
    return n;
  }
  if(w.partId!==HOUSE||w.length<80)return;
  if(w.edgeIndex===0){
    // Long light brick side with ordinary paired windows, not the projecting
    // brown loggia field of the opposite public street.
    field(w,"paleSilicate","pale",0,w.length,w.plinth,w.h);
    for(const [i,x] of [3.4,8.2,12.0,16.2,20.0,24.6,27.4,30.6,34.6,38.9,43.3,47.1,51.3,55.7,
      60.6,63.8,68.1,72.2,76.8,80.1,84.2,88.0,92.7,95.8].entries()){
      for(const [r,y] of [2.24,4.97,7.67,10.42,13.11].entries())
        n+=bank(w,{id:"brickPair."+i+"."+r,centre:x,width:i%6===4?1.10:1.46,centreY:y,height:1.31,panes:2});
    }
    return n;
  }
  if(w.edgeIndex!==2)return;
  field(w,"streetBrick","pale",0,w.length,w.plinth,w.h);
  const stacked=[5.3,13.9,25.3,34.4,45.2,52.7,62.4,73.8,84.5,94.4];
  for(const [i,u] of stacked.entries())for(const [r,y] of [4.97,7.68,10.34,13.05].entries()){
    n+=bank(w,{id:"streetLoggia."+i+"."+r,centre:u,width:i%3===1?2.38:3.43,centreY:y,height:1.18,
      depth:i%3===1?.28:.53,panes:i%3===1?4:6,apron:(i+2*r)%5===1?"darkBrick":(i+r)%3===1?"baseGray":"chalk",
      surround:(i+r)%7===2?"deepBrick":"frame",lowerPanelH:.53});
  }
  for(const [i,u] of [8.9,18.1,21.7,29.4,38.6,42.4,49.7,56.6,59.6,66.6,69.9,78.0,81.4,88.8,91.7].entries())
    for(const [r,y] of [2.02,4.96,7.64,10.31,13.08].entries()){
      if(r===0&&u>33&&u<48)continue;
      n+=bank(w,{id:"streetPair."+i+"."+r,centre:u,width:1.37,centreY:y,height:1.32,panes:2});
    }
  // Panoramas show street-level shop glazing below the central stretch. It is
  // separate opaque window geometry, not copied lettering, people or photos.
  for(const [i,[u,width]] of [[36.1,3.2],[40.2,3.4],[44.1,3.1]].entries())
    n+=bank(w,{id:"streetBays."+i,centre:u!,width:width!,centreY:2.06,height:1.75,panes:3,glass:["smokeGlass","glass2"]});
  return n;
}
const design:HouseReview={
 displayNote:"длинный корпус",
 description:"Дом №2: длинный светлый кирпичный фасад с отдельными полосами лоджий и витринами, на обратной стороне обычные окна. Три кадра. Дальние крылья показаны по карте; только внешняя архитектура.",
 unobserved:{family:"plain",wall:"pale",detail:"baseGray",bayM:3.44},
 fronts:{east:{family:"pale-panel",wall:"pale",detail:"baseGray",bayM:3.62}},
 sightings:["1408431337_649006402_23_1691910942","1408425312_649006178_23_1691910926","1408426696_649010826_23_1759224129"],
 limitedFrontage:true, buildObservedWall:frontage,
};
export const houseTwoCrossroads=surveyedHouse(source,design);
