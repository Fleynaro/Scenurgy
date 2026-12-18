import source from "./fifty-pale-gable.json";
import {surveyedHouse,type HouseReview} from "../../../construction/surveyed-house";
const MAIN="1580486854";
const observations=["1408393076_649020763_23_1759223640","1408390344_649018181_23_1759223631"] as const;
const design:HouseReview={
 displayNote:"палевая стена и высокий фронтон",
 description:"№50. Светлая стена и высокий тёмный фронтон подтверждены двумя положениями камер; не переносим более низкий соседний скат №48. План вспомогательных частей только архивный, скрытые стены без дорисованных окон и входов.",
 unobserved:{family:"plain",bayM:4.33,wall:"seamConcrete",detail:"creamSlat"},fronts:{
   north:{family:"plain",bayM:4.44,wall:"pale",detail:"shopWalnut"},
   east:{family:"plain",bayM:4.95,wall:"chalk",detail:"shopWalnut"},
 },sightings:observations,limitedFrontage:true,facadeEvidence:"two public gable views; screened walls and lower parts neutral",
 floors:p=>p.id===MAIN?2:1,
 photographedRoof:{[MAIN]:{sourceHeightM:6,eaveM:6.17,ridgeM:9.32,approximateRangeM:[8.4,10.3],
   across:[Math.sin(.842),Math.cos(.842)],material:"roof",stationIds:observations,atticLights:false}},
 buildObservedWall:w=>{
   if(w.partId!==MAIN)return 0;
   if(w.outward[1]>.43&&w.length>3.5){
     w.rect("upperGableBacking","contrastingPlaster","chalk",0,w.length,w.h-.44,w.h,.017);
     w.rect("darkRoofTrim","weatheredRoofEdge","deepBrick",0,w.length,w.h-.27,w.h-.13,.031);
   }
   return 0;
 },
};
export const fiftyPaleGable=surveyedHouse(source,design);
