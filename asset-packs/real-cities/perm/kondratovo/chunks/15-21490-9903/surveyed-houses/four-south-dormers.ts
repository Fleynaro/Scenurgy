import source from "./four-south-dormers.json";
import {surveyedHouse,type HouseReview,type ReviewedWall} from "../../../construction/surveyed-house";
import {bank,field} from "../../../construction/registered-openings";
const MAIN="1580487674";
const A="1408421840_649032979_23_1759225486",B="1408415636_649032395_23_1759225496";
function facade(w:ReviewedWall):number|undefined{
  if(w.partId!==MAIN)return 0; // Mapped annexes, not invented service doors.
  const L=w.length;
  if(w.edgeIndex!==0)return;
  field(w,"unpaintedMutedBoard","pavement",0,L,w.plinth,w.h);
  // Only the higher, partly visible fronts have reconstructed windows.
  field(w,"olderWhiteSashStrip","chalk",L*.10,L*.75,3.15,4.81,.044);
  let n=0;
  for(const [i,x] of [.19,.38,.67].entries())
    n+=bank(w,{id:"smallUpperSash."+i,centre:L*x,width:1.36,centreY:4.09,height:1.37,panes:2});
  return n;
}
const design:HouseReview={
  displayNote:"низкий южный дом",
  description:"Малоэтажный №4: на двух дальних кадрах читается тёмный конёк над светлой стеной. Упрощённый профиль крыши и отдельные архивные пристройки; детали её малых фронтонов скрыты или не подтверждены.",
  unobserved:{family:"plain",wall:"pavement",detail:"warmBand",bayM:4.46},
  fronts:{},sightings:[A,B],limitedFrontage:true, floors:p=>p.id===MAIN?2:1,
  photographedRoof:{[MAIN]:{sourceHeightM:6,eaveM:6.18,ridgeM:9.12,approximateRangeM:[8,11],
    across:[Math.sin(.058),Math.cos(.058)],material:"roof",stationIds:[A,B]}},
  buildObservedWall:facade,
};
export const houseFourSouthDormers=surveyedHouse(source,design);
