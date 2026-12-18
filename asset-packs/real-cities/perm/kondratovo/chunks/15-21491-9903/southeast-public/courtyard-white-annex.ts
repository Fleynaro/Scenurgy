import source from "./courtyard-white-annex.source.json";
import {observedFrontage,type VerifiedSource} from "../../../construction/observed-frontage";

/** This separate low courtyard mass is confirmed by three near corners. Only
 * outside pigment and silhouette are interpreted; no service role or access
 * is inferred from an otherwise blank wall, and no people or parked cars. */
export const southCourtyardWhiteAnnex=observedFrontage(source as unknown as VerifiedSource,{
 heading:"Кондратово • светлый дворовый корпус",category:"Дома",
 description:"Отдельный низкий дворовый корпус с тёплым светлым фасадом, розоватым цоколем, горизонтальными швами и плоским кровельным краем. Точный план, без непроверенных проёмов или назначения.",
 witnesses:["1408443518_649042971_23_1691909431","1408444031_649042960_23_1691909432","1408441758_649042028_23_1691909424","1408445045_649042904_23_1691909436"],
 mainInk:"chalk",base:"salmonPanel",roof:"roof",
 draw(w,mode){
  if(mode==="archive")return;
  const l=w.length;
  // The panorama shows painted lower courses and the same roof cap from two
  // sides. These are exterior finishes, not a separate block or basement.
  w.wall("paintedPlinth","paintedMasonry","salmonPanel",.005,l-.005,.44,1.06,.016);
  w.solid("foldedDrip","roofFlashing","fadedZincRoof",l*.5,5.92,l-.03,.10,.18);
  if(w.edge===1||w.edge===2||w.edge===3)
   for(const [i,y] of [1.98,3.92].entries())w.wall("longMortarJoint"+i,"facadeJoint","sill",.015,l-.015,y,y+.019,.021);
  if(w.lod==="near")for(const [i,v] of [.31,.63].entries()){
   const x=l*v;
   w.wall("minorPaintJoint"+i,"paintedPanelSeam","panelConcrete",x,x+.025,1.11,5.70,.021);
  }
 }
});
