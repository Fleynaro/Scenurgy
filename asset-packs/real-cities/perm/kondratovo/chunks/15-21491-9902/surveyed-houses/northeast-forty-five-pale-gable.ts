import source from "./northeast-forty-five-pale-gable.json";
import {surveyedHouse,type HouseReview,type ReviewedWall} from "../../../construction/surveyed-house";
import {bank,field} from "../../../construction/registered-openings";
const obs=["1408445695_648971941_23_1758789085","1408443369_648974378_23_1758789088"] as const;
function front(w:ReviewedWall):number{
 const L=w.length;
 if(w.outward[1]<.42&&w.outward[0]>-.62)return 0;
 field(w,"quietPaleStreetPlane","chalk",0,L,w.plinth,w.h);
 field(w,"screenBottomGrey","baseGray",0,L,w.plinth,Math.min(w.h-.22,1.83),.033);
 field(w,"straightBrownEave","deepBrick",0,L,w.h-.24,w.h-.077,.039);
 if(L>4.15){
  const centre=L*.38;
  field(w,"shadowBesidePaleRib","seamConcrete",centre-.30,centre-.19,w.plinth+.33,w.h-.26,.04);
  field(w,"paleNarrowRib","sill",centre-.17,centre+.16,w.plinth+.30,w.h-.25,.067);
  let n=bank(w,{id:"narrowPublicUpperPane",centre:L*.66,width:Math.min(1.28,L*.22),centreY:w.h-1.52,height:1.18,panes:2});
  if(L>7.3&&w.outward[1]>.75)n+=bank(w,{id:"oneShortDarkPane",centre:L*.83,width:1.01,centreY:2.17,height:.95,panes:1});
  return n;
 }
 return 0;
}
const design:HouseReview={
 displayNote:"северо-восток · светлый дом под прямым скатом",
 description:"У отдельного №45 видны светлая стена с вертикальным выступом и более низкая тёмная кровля. Она не перенесена с соседнего охристого дома. Проекция дальних косых кадров даёт широкий диапазон высоты; карта остаётся исходными 6 м, низ за растительностью нейтрален.",
 unobserved:{family:"plain",wall:"pale",detail:"seamConcrete",bayM:5.6},fronts:{},
 sightings:obs,limitedFrontage:true,facadeEvidence:"two separate public views of pale exterior and dark gable; low confidence in lower wall heights",
 streetPlinth:"baseGray",floors:()=>2,
 photographedRoof:{[source.group]:{sourceHeightM:6,eaveM:5.23,ridgeM:7.83,approximateRangeM:[6.55,9.25],
    across:[-Math.sin(.19),Math.cos(.19)],material:"roof",stationIds:obs,atticLights:false}},
 buildObservedWall:front,
};
export const northeastFortyFivePaleGable=surveyedHouse(source,design);
