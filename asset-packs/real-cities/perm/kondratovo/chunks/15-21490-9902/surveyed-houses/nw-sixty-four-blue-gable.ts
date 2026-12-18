import source from "./nw-sixty-four-blue-gable.json";
import {surveyedHouse,type HouseReview,type ReviewedWall} from "../../../construction/surveyed-house";
import {field} from "../../../construction/registered-openings";
const MAIN="4124003032";
const obs=["1408392038_648981026_23_1759223503","1408390404_648983653_23_1759223508"] as const;
function siding(w:ReviewedWall):number{
  const L=w.length;
  if(w.partId!==MAIN)return 0;
  if(w.outward[1]<-.61){
    field(w,"blueGreyStreetBoards","darkBlue",0,L,w.plinth,w.h,.028);
    if(w.h<4.6)field(w,"mutedUpperEdge","baseGray",0,L,w.h-.20,w.h-.105,.032);
    if(w.lod!=="far"){
      for(const [i,x] of [.12,.42,.74,.93].entries())
        field(w,"quietVerticalBoardJoint."+i,"shopCharcoal",L*x-.018,L*x+.018,w.plinth+.21,w.h-.10,.039);
    }
  }
  return 0;
}
const design:HouseReview={
  displayNote:"сине-серый низ и охристый фронтон",
  description:"№64: новая близкая панорама показывает глухой сине-серый низ и охристый двускатный верх. Старый боковой ракурс подтверждает тот же фронтон между веток. Малый объём сзади оставлен в исходной форме, закрытые стены без выдуманных проёмов.",
  unobserved:{family:"plain",wall:"pavement",detail:"seamConcrete",bayM:5.8},
  fronts:{south:{family:"plain",wall:"warmBand",detail:"darkBlue",bayM:4.55}},
  sightings:obs,limitedFrontage:true,facadeEvidence:"new nearby public gable and independent partially screened confirmation; unobserved sides neutral",
  streetPlinth:"seamConcrete",floors:()=>1,
  photographedRoof:{[MAIN]:{sourceHeightM:6,eaveM:3.73,ridgeM:5.58,approximateRangeM:[5.0,6.15],across:[Math.cos(.435),Math.sin(.435)],
    material:"door",stationIds:obs,atticLights:false}},
  buildObservedWall:siding,
};
export const northwestSixtyFourBlueGable=surveyedHouse(source,design);
