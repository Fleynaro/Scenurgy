import source from "./nw-thirteen-a-red-hip.json";
import {surveyedHouse,type HouseReview} from "../../../construction/surveyed-house";
import {field} from "../../../construction/registered-openings";
const obs=["1408392038_648981026_23_1759223503","1408394710_648979409_23_1759223498"] as const;
const review:HouseReview={
 displayNote:"красная вальма над светлой стеной",
 description:"№13А: красная вальма видна поверх зелени в двух направлениях. Лучи пересекают этот контур, не соседнюю синюю крышу. Светлая верхняя плоскость частично наблюдается; невидимые секции оставлены нейтральными, исходная высота не выдумана.",
 unobserved:{family:"plain",wall:"pale",detail:"stone",bayM:4.5},fronts:{
   east:{family:"plain",wall:"chalk",detail:"deepBrick",bayM:5.4},
 },sightings:obs,limitedFrontage:true,facadeEvidence:"two separated red-roof views; wall screened and not reconstructed as a detailed facade",
 floors:()=>2,photographedRoof:{[source.group]:{sourceHeightM:0,eaveM:5.90,ridgeM:8.15,approximateRangeM:[7.45,8.95],
   across:[Math.cos(-.80),Math.sin(-.80)],material:"terra",dutchHip:{runM:3.90,at:"northward"},stationIds:obs}},
 buildObservedWall:w=>{
   if(w.outward[0]>.55&&w.h>4)field(w,"lightTopWall","chalk",0,w.length,w.h-.70,w.h-.10,.023);
   return 0;
 },
};
export const northwestThirteenARedHip=surveyedHouse(source,review);
