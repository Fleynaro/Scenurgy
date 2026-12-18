import source from "./two-six-east-hip.json";
import {surveyedHouse,type HouseReview} from "../../../construction/surveyed-house";
const observations=["1408453128_649011635_23_1759224416","1408450235_649012971_23_1759224409"] as const;
const design:HouseReview={
 displayNote:"низкая вальмовая кровля",
 description:"№2/6. Две разнесённые точки видят одну и ту же тёмную четырёхскатную крышу, а не высокий дом за ней. Ширина и положение из исходной геометрии; стены за экраном нейтральные, проёмы не заявлены.",
 unobserved:{family:"plain",bayM:4.60,wall:"pavement",detail:"deepBrick"},fronts:{},
 sightings:observations,limitedFrontage:true,facadeEvidence:"two public hip-roof views; walls obscured and approximated",
 floors:()=>1,streetPlinth:"seamConcrete",
 photographedRoof:{[source.group]:{sourceHeightM:3,eaveM:3.7,ridgeM:7.24,approximateRangeM:[6.3,8.1],
   across:[Math.cos(.238),Math.sin(.238)],dutchHip:{runM:4.45,at:"northward"},material:"door",stationIds:observations}},
 buildObservedWall:w=>{
    if(w.outward[1]<-.35&&w.h>2)w.rect("plainDarkEave","weatheredRoofEdge","deepBrick",0,w.length,w.h-.17,w.h,.042);
    return 0;
 },
};
export const twoSixEastHip=surveyedHouse(source,design);
