import {observedFrontage,type VerifiedSource} from "../../../construction/observed-frontage";
import source from "./g6985985830.source.json";

/** This 3-m owner is the dark horizontal building behind the brighter,
 * separately modelled foreground row. Foliage hides its actual openings. */
export const darkOpenVergeRow=observedFrontage(source as unknown as VerifiedSource,{
 heading:"Кондратово — тёмный вытянутый корпус на Водопроводной",
 category:"Дома",description:"Различимый тёмный горизонтальный силуэт, исходная трёхметровая высота. Проёмы за растительностью оставлены нейтральными.",
 witnesses:["1408464868_648950864_23_1758789056","1408467003_648948629_23_1758789053","1408469300_648946259_23_1758789049"],
 mainInk:"seamConcrete",base:"panelConcrete",roof:"roof",
 partNamespace:"kondratovo.vodOpenVergeDarkRow",
 draw(w,m){
  if(m==="archive"||w.outward[0]>-.55||w.length<15)return;
  w.wall("weatheredFascia","roofFascia","darkBrick",.09,w.length-.09,2.73,2.96,.014);
  if(w.lod==="near")for(let j=1;j<Math.ceil(w.length/4.5);j++){
   const x=j*4.5;
   w.wall("panel"+j,"weatheredJoint","umber",x-.019,x+.019,2.75,2.95,.016);
  }
 },
});