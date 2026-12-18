import source from "./g6457019532.source.json";
import {observedFrontage,type VerifiedSource} from "../../../construction/observed-frontage";

const ref={...source,ownerTile:source.sourceTile,refs:[source.sourceTile],label:source.id} as unknown as VerifiedSource;
// The public-facing side is visible only beyond the low roadside guard.
// Recess and pigments are coarse, not a reconstruction of business signage.
export const lowerVodoprovodnayaRedFront=observedFrontage(ref,{
 heading:"Кондратово — красно-бурый уличный корпус",
 category:"Дома",
 description:"Сохранены исходный план и высота; с улицы уточнены неброская облицовка и кромка покрытия.",
 witnesses:["1408473756_648941722_23_1758789042","1408471340_648944103_23_1758789046","1408475915_648939521_23_1758789039"],
 mainInk:"russet",base:"seamConcrete",roof:"weatheredAnthraciteRoof",
 partNamespace:"archiveLowerVodoprovodnayaRedFront",
 draw(w,m){
  if(m==="archive"||(w.edge!==2&&w.edge!==3))return;
  const L=w.length;
  w.wall("weatheredCap","metalRoofFascia","agedBrownRibbedMetal",0,L,2.851,2.997,.031);
  if(w.edge===2)w.wall("recessedGrayPanel","observedFrontagePanel","door",L*.39,L*.77,.46,2.28,.042);
  if(w.lod!=="far")for(let i=1,n=w.lod==="near"?8:4;i<n;i++){
   const x=L*i/n;
   if(w.edge!==2||i/n<.39||i/n>.77)
    w.wall("panelJoin"+i,"sheetCladdingSeam","deepBrick",x-.012,x+.012,.49,2.83,.019);
  }
 },
});
