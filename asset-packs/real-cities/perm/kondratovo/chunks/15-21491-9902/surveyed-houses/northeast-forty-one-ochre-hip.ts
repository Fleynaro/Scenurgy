import source from "./northeast-forty-one-ochre-hip.json";
import {surveyedHouse,type HouseReview,type ReviewedWall} from "../../../construction/surveyed-house";
import {bank,field} from "../../../construction/registered-openings";
const MAIN="1580394854";
const obs=["1408445695_648971941_23_1758789085","1408443369_648974378_23_1758789088"] as const;
function frontage(w:ReviewedWall):number{
 const L=w.length;
 if(w.partId!==MAIN)return 0;
 const seen=w.outward[1]>.52||w.outward[0]<-.52;
 if(!seen)return 0;
 field(w,"warmYellowUpperWall","warmBrick",0,L,w.plinth,w.h,.024);
 field(w,"quietBrickUnderEave","deepBrick",0,L,w.h-.31,w.h-.12,.041);
 if(w.h>7){
  field(w,"lowerWarmStoneCourse","warmBand",0,L,w.plinth,2.23,.033);
  field(w,"lowerMasonryDivider","darkBrick",0,L,2.23,2.46,.045);
 }
 if(L<3.4)return 0;
 const y=w.h>7?5.20:3.90;
 if(w.outward[1]>.52){
  return bank(w,{id:"northMainLight",centre:L*.35,width:Math.min(2.57,L*.34),centreY:y,height:1.46,panes:3})+
    (L>7?bank(w,{id:"northNarrowLight",centre:L*.72,width:1.41,centreY:y+.05,height:1.53,panes:2}):0);
 }
 return bank(w,{id:"westPairedLight",centre:L*.52,width:Math.min(2.05,L*.36),centreY:y+.1,height:1.65,panes:2});
}
const review:HouseReview={
 displayNote:"северо-восток · охристый дом с тёмной вальмой",
 description:"№41 подтверждён двумя открытыми видами через поле: охристые стены, широкий тёмный четырёхскатный верх и светлая выступающая труба. Приблизительная высота по проекции отделена от исходной отметки 6 м. Низ и малые боковые оболочки за ограждением оставлены без придуманных входов и окон.",
 unobserved:{family:"plain",wall:"warmBrick",detail:"warmBand",bayM:5.7},fronts:{},
 sightings:obs,limitedFrontage:true,facadeEvidence:"separated NW exterior views; roof profile estimated with bounded relative terrain correction; screened details neutral",
 streetPlinth:"stone",floors:p=>p.id===MAIN?2:1,
 photographedRoof:{[MAIN]:{sourceHeightM:6,eaveM:8.94,ridgeM:13.56,approximateRangeM:[12.4,15.20],
    across:[-Math.sin(.20),Math.cos(.20)],material:"door",stationIds:obs,
    dutchHip:{runM:5.18,at:"northward"},
    roofStack:{acrossFraction:.49,alongFraction:.58,widthM:.69,lengthM:1.06,riseAboveRidgeM:1.16,finish:"warmBrick"}}},
 buildObservedWall:frontage,
};
export const northeastFortyOneOchreHip=surveyedHouse(source,review);
