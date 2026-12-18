import source from "./seventeen-low-hip.json";
import {surveyedHouse,type HouseReview,type ReviewedWall,type StudyHeightMode} from "../../../construction/surveyed-house";
import {bank,field} from "../../../construction/registered-openings";

const EAST="1408412517_649032114_23_1759225500",WEST="1408407297_649030778_23_1759225511";
const FRONT="1408409492_649031856_23_1759225505";

/** Preserve the earlier archival renderer for comparing the genuine
 * six-metre reference shell independently of the visual treatment. */
function archiveFace(w:ReviewedWall):number|undefined{
 if(w.edgeIndex===0)return;
 const L=w.length,front=w.edgeIndex===2;
 let k=0;
 field(w,"greyRoughPlaster","pale",0,L,w.plinth,w.h,.031);
 for(const [i,x] of (front?[.26,.66,.86]:w.edgeIndex===3?[.18,.38,.74,.88]:[.22,.43,.73,.91]).entries()){
  k+=bank(w,{id:"upperSilverSash."+i,centre:L*x,width:i%2===0?1.54:1.35,centreY:4.75,height:1.61,panes:2});
  if(!front&&i===1||i===2)
   k+=bank(w,{id:"lowerSilverSash."+i,centre:L*x,width:1.30,centreY:2.12,height:1.49,panes:2});
 }
 field(w,"smallWindowSills","stone",0,L,3.88,3.96,.048);
 return k;
}

/** Two actual street-facing window banks, thin weathered masonry friezes
 * and a lower facade hidden by vegetation instead of invented entrances.
 * @param w One edge in the original source wall direction and scale.
 * @param mode Independent height option; archive mode keeps its recipe. */
function face(w:ReviewedWall,mode:StudyHeightMode){
 if(mode==="archive")return archiveFace(w);
 const L=w.length;
 if(w.edgeIndex!==0){
  // The roof eaves have a visibly dark return on the photographed fronts.
  w.box("darkZincEave","metalRoofEdge","shopCharcoal",L*.5,w.h-.081,L+.045,.119,.29);
  w.box("agedSoffitBoard","roofSoffit","stone",L*.5,w.h-.165,L-.011,.061,.215);
 }
 if(w.edgeIndex!==1&&w.edgeIndex!==2)return 0;
 const fr=w.edgeIndex===2;
 field(w,"observedUpperSilicate","panelConcrete",.013,L-.013,3.55,w.h-.13,.024);
 if(w.lod!=="far"){
  field(w,"softHorizontalMasonryJoint","seamConcrete",.019,L-.020,3.54,3.601,.039);
  // These are courses on the face beneath the roof, not a row of frames.
  field(w,"softUpperBrickCourse","pale",.021,L-.020,6.81,6.88,.038);
 }
 let windows=0;
 const seen=fr?[[.236,5.91,1.42],[.617,6.16,1.51]]:[[.243,4.23,1.25],[.605,4.19,1.26]];
 for(const [i,[q,y,width]] of seen.entries()){
  if(q===undefined||y===undefined||width===undefined)continue;
  const x=L*q;
  field(w,"measuredOchreReveal."+i,"warmBand",x-width/2-.138,x+width/2+.138,y-.79,y+.762,.041);
  windows+=bank(w,{id:(fr?"observedNorthPair.":"observedWestSash.")+i,
     centre:x,width,centreY:y,height:fr?1.44:1.29,panes:i===0?2:3,glass:["curtain","glass3","smokeGlass"]});
  if(w.lod!=="far")
   w.box("silicateSill."+i,"windowSill","sill",x,y-(fr?.747:.688),width+.28,.068,.142);
 }
 return windows;
}
const design:HouseReview={
  displayNote:"фальцевая кровля и светлый кирпич",
  description:"Дом №17: холодная крупная вальмовая кровля, высокий тёмный фронтон и разные северные и западные оконные зоны. Нижняя зелёная кромка закрыта в исходных ракурсах и новых входов нет.",
  unobserved:{family:"plain",wall:"pale",detail:"stone",bayM:4.12},
  fronts:{},sightings:[EAST,WEST,FRONT],floors:()=>2,
  facadeEvidence:"three public sightings; raised roof, north pair and partial west upper wall verified; hidden base and returns remain provisional",
  limitedFrontage:true,streetPlinth:"stone",
  photographedRoof:{
    "1580487354":{sourceHeightM:6,eaveM:7.1,ridgeM:11.9,approximateRangeM:[10.5,13.5],
      across:[Math.cos(.086),-Math.sin(.086)], material:"fadedZincRoof",stationIds:[EAST,WEST,FRONT],
      dutchHip:{runM:6.20,upperBreakM:3.42,at:"northward"},
      dutchFrontage:{finish:"baseGray",panel:{widthM:1.13,heightM:.52,centreM:10.63,acrossOffsetM:-.26,
         surround:"shopCharcoal",inset:"glass2"},standingSeams:{pitchM:.77,halfWidthM:.018,riseM:.011,metal:"zinc"}}},
  },buildObservedWall:face,
};
export const houseSeventeenLowHip=surveyedHouse(source,design);
