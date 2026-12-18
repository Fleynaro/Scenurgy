import source from "./low-two-south.json";
import {surveyedHouse,type HouseReview} from "../../../construction/surveyed-house";
const MAIN="1580487634";
const observations=["1408418649_649032709_23_1759225491","1408421840_649032979_23_1759225486"] as const;
/** Both camera rays pass through the same main contour on the copper-brown
 * roof level. The street-level foliage still hides the lower wall and doors. */
const facade:HouseReview={
 displayNote:"кирпичный верх над карнизом",
 description:"Южный №2. Две уличные камеры показывают кирпичный верх, тёмный свес и узкую повышенную часть кровли. Высота и профиль по фото приблизительны; за зеленью нижний фасад не читается, архивные крылья без произвольной детализации.",
 unobserved:{family:"plain",bayM:3.74,wall:"russet",detail:"seamConcrete"},
 fronts:{north:{family:"plain",bayM:3.8,wall:"rust",detail:"deepBrick"}, east:{family:"plain",bayM:3.45,wall:"russet",detail:"deepBrick"}},
 sightings:observations,limitedFrontage:true,facadeEvidence:"two public upper-wall and roof views; lower private elevations remain provisional and are not reconstructed",
 floors:p=>p.id===MAIN?2:1,
 photographedRoof:{[MAIN]:{sourceHeightM:6,eaveM:7.85,ridgeM:10.4,approximateRangeM:[9.3,11.3],
  across:[-Math.sin(.06),Math.cos(.06)],material:"roof",stationIds:observations,
  dutchHip:{runM:3.38,at:"northward"},
  loft:{lowerRidgeM:8.92,eaveM:9.76,depthM:2.28,from:.23,to:.76,finish:"rust",northGlass:true}}},
 buildObservedWall:w=>{
   if(w.partId===MAIN&&w.outward[1]>.4&&w.h>7)w.rect("observedDarkEave","weatheredRoofEdge","deepBrick",0,w.length,w.h-.20,w.h,.026);
   return 0;
 },
};
export const lowTwo=surveyedHouse(source,facade);
