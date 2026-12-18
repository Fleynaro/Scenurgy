import source from "./seventeen-low-hip.json";
import {surveyedHouse,type HouseReview,type ReviewedWall} from "../../../construction/surveyed-house";
import {bank,field} from "../../../construction/registered-openings";

const EAST="1408412517_649032114_23_1759225500",WEST="1408407297_649030778_23_1759225511";
const FRONT="1408409492_649031856_23_1759225505";
function facade(w:ReviewedWall):number|undefined{
  if(w.edgeIndex===0)return;
  const L=w.length, front=w.edgeIndex===2;
  let k=0;
  field(w,"greyRoughPlaster","pale",0,L,w.plinth,w.h,.031);
  // The two strips of visible openings are unequal; the unknown screened
  // ground floor has no entrance inventory or personal objects.
  for(const [i,x] of (front?[.26,.66,.86]:w.edgeIndex===3?[.18,.38,.74,.88]:[.22,.43,.73,.91]).entries()){
    k+=bank(w,{id:"upperSilverSash."+i,centre:L*x,width:i%2===0?1.54:1.35,centreY:4.75,height:1.61,panes:2});
    if(!front&&i===1||i===2)
      k+=bank(w,{id:"lowerSilverSash."+i,centre:L*x,width:1.30,centreY:2.12,height:1.49,panes:2});
  }
  field(w,"smallWindowSills","stone",0,L,3.88,3.96,.048);
  return k;
}
const design:HouseReview={
  displayNote:"вальмовая крыша с фронтоном",
  description:"Малоэтажный дом №17: светло-серые стены, четыре ската с приподнятым фронтоном и менее широкий правый оконный проём. Крыша сверена с трёх сторон, высота приблизительная, низ частично закрыт.",
  unobserved:{family:"plain",wall:"pale",detail:"stone",bayM:4.12},
  fronts:{},sightings:[EAST,WEST,FRONT],floors:()=>2,
  limitedFrontage:true,streetPlinth:"stone",
  photographedRoof:{
    "1580487354":{sourceHeightM:6,eaveM:7.1,ridgeM:11.9,approximateRangeM:[10.5,13.5],
      across:[Math.cos(.086),-Math.sin(.086)], material:"fadedZincRoof",stationIds:[EAST,WEST,FRONT],
      dutchHip:{runM:6.20,upperBreakM:3.42,at:"northward"}},
  },buildObservedWall:facade,
};
export const houseSeventeenLowHip=surveyedHouse(source,design);
