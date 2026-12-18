import source from "./eleven-low-gable.json";
import {surveyedHouse,type HouseReview,type ReviewedWall,type StudyHeightMode} from "../../../construction/surveyed-house";
import {bank,field} from "../../../construction/registered-openings";

const MAIN="1580487894";
const WEST="1408421840_649032979_23_1759225486", NORTH="1408424996_649033259_23_1759225482";
const WEST2="1408418649_649032709_23_1759225491";

/** Preserve the owner’s preceding archive presentation beside the newly
 * fitted streetscape, including the underlying 9/3/3 m comparisons.
 * @param w One wall of one of the source parts.
 * @returns Legacy glazing group count or the normal comparative treatment. */
function archiveFace(w:ReviewedWall):number|undefined{
 if(w.partId!==MAIN)return 0;
 if(w.edgeIndex!==2&&w.edgeIndex!==1)return;
 let n=0;
 field(w,"oldLimeWall","pale",0,w.length,w.plinth,w.h);
 if(w.edgeIndex===2){
  field(w,"enclosedPorchTimber","chalk",w.length*.24,w.length*.93,3.15,5.37,.037);
  n+=bank(w,{id:"woodenVeranda",centre:w.length*.59,centreY:4.29,width:w.length*.68,
     height:1.66,panes:9,depth:.23,glass:["curtain","glass3","smokeGlass"]});
  n+=bank(w,{id:"verandaEndLight",centre:w.length*.13,centreY:4.27,width:1.07,height:1.37,panes:2});
  for(const k of [.36,.72])n+=bank(w,{id:"plainLowerLight."+k,centre:w.length*k,centreY:2.18,width:1.13,height:1.13,panes:2});
 }else{
  field(w,"gableBoardBreak","pavement",0,w.length,5.87,6.53,.04);
  for(const k of [.24,.53,.80])n+=bank(w,{id:"timberBandedSide."+k,centre:w.length*k,centreY:4.31,width:1.03,height:1.18,panes:2});
 }
 return n;
}

/** Geometry only at the two registered frontage planes; leave covered bases
 * and indistinct auxiliary walls plain rather than inventing lower rooms.
 * @param w Original edge and physical material contract.
 * @param mode Independent archive or photographic presentation. */
function face(w:ReviewedWall,mode:StudyHeightMode):number|undefined{
 if(mode==="archive")return archiveFace(w);
 if(w.partId!==MAIN)return 0;
 const L=w.length;
 if(w.edgeIndex===1){
  // Northwest photo sees the close white veranda across the WEST wall.
  // Its three sash sections only overlap at the common wood mullions.
  field(w,"observedWestBoardPanel","chalk",L*.07,L*.79,4.41,6.66,.018);
  w.box("westLoggiaSoffit","verandaApron","baseGray",L*.455,4.72,L*.75,.30,.284);
  w.box("westCanopy","verandaEave","fadedZincRoof",L*.455,6.523,L*.778,.171,.36);
  let count=0;
  for(const [i,[part,width,panes]] of ([[.18,.19,3],[.413,.268,4],[.671,.223,3]] as const).entries()){
   count+=bank(w,{id:"observedWestVeranda."+i,centre:L*part,centreY:5.72,
    width:L*width,height:1.23,panes,depth:.30,glass:["curtain","glass3","smokeGlass"],surround:"sill"});
  }
  return count;
 }
 if(w.edgeIndex===2){
  // The straight silver roof reads over continuous pale vertical timber,
  // with separate discrete upper windows, not the veranda on this side.
  field(w,"observedNorthVerticalBoard","creamSlat",0,L,2.38,6.67,.022);
  w.box("northEaveStrip","metalRoofEdge","shopCharcoal",L*.5,6.638,L-.021,.113,.155);
  if(w.lod!=="far")for(let i=1;i<Math.floor(L/.46);i++){
   const u=L*i/Math.floor(L/.46);
   w.rect("observedNorthBoardJoin."+i,"verticalTimberJoin","seamConcrete",u-.010,u+.010,4.02,6.55,.032);
  }
  let n=0;
  for(const [i,x] of [.109,.248,.466].entries())
   n+=bank(w,{id:"observedNorthSeparateLight."+i,centre:L*x,centreY:[5.05,4.91,4.63][i]!,width:i===0?1.27:1.13,
    height:1.41,panes:i===0?3:2,glass:["curtain","smokeGlass","glass3"],surround:"sill"});
  return n;
 }
 if(w.edgeIndex===7){
  // No ground-floor windows were readable under foliage; keep the observed
  // high wood cheek, without inventing access or glazing behind the trees.
  field(w,"observedUpperWestCheek","chalk",.02,L-.02,4.9,6.65,.018);
 }
 return 0;
}
const design:HouseReview={
 displayNote:"ступенчатая цинковая кровля",
 description:"Дом №11 на Садовом: длинная низкая часть под оцинкованным скатом, высокий щипец сзади и светлая веранда на западной стороне. Северные окна отдельные; скрытые нижние фасады оставлены без новых проёмов.",
 unobserved:{family:"plain",wall:"pale",detail:"pavement",bayM:3.62},
 fronts:{west:{family:"plain",wall:"pale",detail:"pavement",bayM:4.42}},
 sightings:[WEST,NORTH,WEST2],limitedFrontage:true,facadeEvidence:"public north and northwest roof and upper frontage; screened lower details left neutral",
 floors:part=>part.id===MAIN?2:1,
 photographedRoof:{[MAIN]:{sourceHeightM:9,eaveM:6.70,ridgeM:11.55,approximateRangeM:[10.5,12.9],
  across:[Math.sin(.080),Math.cos(.080)],material:"zinc",stationIds:[WEST,NORTH],
  steppedGable:{divide:[0,4],tallSide:"south",lowerRidgeM:9.35,upperEaveM:8.38,riserFinish:"chalk"}}},
 buildObservedWall:face,
};
export const houseElevenLowGable=surveyedHouse(source,design);
