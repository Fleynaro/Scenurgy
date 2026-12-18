import source from "./g6457155362.source.json";
import {observedFrontage,type VerifiedSource} from "../../../construction/observed-frontage";

const ref={...source,ownerTile:source.sourceTile,refs:[source.sourceTile],label:source.id} as unknown as VerifiedSource;
// Color family is visible; individual doors of this narrow volume are not.
// Do not borrow the neighbouring premise's readable sign or invent glazing.
export const lowerVodoprovodnayaOchreFront=observedFrontage(ref,{
 heading:"Кондратово — узкий корпус нижней Водопроводной",
 category:"Дома",
 description:"Бурый уличный корпус в исходном контуре. Скрытые проёмы не реконструировались.",
 witnesses:["1408473756_648941722_23_1758789042","1408471340_648944103_23_1758789046","1408475915_648939521_23_1758789039"],
 mainInk:"deepBrick",base:"seamConcrete",roof:"brownSlateRoof",
 partNamespace:"archiveLowerVodoprovodnayaOchreFront",
 draw(w,m){
  if(m==="archive"||(w.edge!==2&&w.edge!==3))return;
  const L=w.length;
  w.wall("redBand","metalRoofFascia","rust",0,L,2.78,2.990,.032);
  if(w.lod!=="far")for(let i=1,n=w.lod==="near"?12:5;i<n;i++){
   const x=L*i/n;w.wall("rib"+i,"sheetCladdingSeam","russet",x-.016,x+.016,.46,2.77,.020);
  }
 },
});
