import source from "./forty-eight-zinc.json";
import {surveyedHouse,type HouseReview} from "../../../construction/surveyed-house";
const MAIN="1580486904";
const observations=["1408393076_649020763_23_1759223640","1408390344_649018181_23_1759223631"] as const;
const design:HouseReview={
 displayNote:"светлая кровля",
 description:"№48. На двух уличных ракурсах виден низкий серый скат за передними объёмами, отдельно от высокого фронтона №50. Верх и узкая полоса красноватой кладки приблизительны; нижние стены и покрытия пристроек по фотографиям не восстановлены.",
 unobserved:{family:"plain",bayM:4.0,wall:"pale",detail:"deepBrick"},fronts:{},
 sightings:observations,limitedFrontage:true,facadeEvidence:"two public roof/profile views; only a partial band of wall; other elevations neutral",
 floors:p=>p.id===MAIN?2:1,streetPlinth:"baseGray",
 photographedRoof:{[MAIN]:{sourceHeightM:6,eaveM:5.63,ridgeM:7.8,approximateRangeM:[6.8,8.8],
  across:[Math.sin(.845),Math.cos(.845)],material:"fadedZincRoof",stationIds:observations,atticLights:false}},
 buildObservedWall:w=>{
   if(w.partId!==MAIN)return 0;
   if(w.outward[1]>.46)w.rect("brickSeenBelowEave","upperBrickBand","russet",0,w.length,Math.min(3.45,w.h-.26),w.h,.022);
   return 0; // Deliberately no invented openings behind the vegetation.
 },
};
export const fortyEightZinc=surveyedHouse(source,design);
