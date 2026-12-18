import source from "./g1580376184.source.json";
import {observedFrontage,type VerifiedSource} from "../../../construction/observed-frontage";

const survey={...source,ownerTile:source.sourceTile,refs:[source.sourceTile],label:source.id} as unknown as VerifiedSource;
export const lowerVodoprovodnayaLongLowShell=observedFrontage(survey,{
 heading:"Кондратово — протяжённый низкий корпус за зеленью",
 category:"Дома",
 description:"Точная ломаная исходного плана. Из панорам восстановлен только общий тон видимой полосы кровли.",
 witnesses:["1408464868_648950864_23_1758789056","1408462601_648953289_23_1758789059","1408467003_648948629_23_1758789053"],
 mainInk:"seamConcrete",base:"stone",roof:"weatheredAnthraciteRoof",
 partNamespace:"archiveLowerVodoprovodnayaLongLowShell",
 draw(w,m){
  if(m==="archive"||w.length<4||w.outward[0]>.25)return;
  // A low continuous roof fascia reads above the brush. Behind it no access
  // gaps, field equipment, building identity or entrances are claimed.
  w.wall("darkRoofRim","metalRoofFascia","agedBrownRibbedMetal",0,w.length,2.814,2.991,.026);
 },
});
