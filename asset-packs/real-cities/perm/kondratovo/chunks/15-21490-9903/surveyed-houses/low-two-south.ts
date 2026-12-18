import source from "./low-two-south.json";
import {surveyedHouse,type HouseReview} from "../../../construction/surveyed-house";
/** Only the upper public silhouette is visible through the trees. Source
 * geometry does not become a verified facade merely by having a nearby pin. */
const facade:HouseReview={
 description:"Южный малоэтажный корпус 2: показаны контур из карты и красноватая верхняя часть с двух уличных ракурсов. Нижний фасад за растительностью условный; высота не уточнялась.",
 unobserved:{family:"plain",bayM:3.74,wall:"russet",detail:"seamConcrete"},
 fronts:{
   north:{family:"plain",bayM:3.8,wall:"rust",detail:"deepBrick"},
   east:{family:"plain",bayM:3.45,wall:"russet",detail:"deepBrick"},
 },
 sightings:["1408418649_649032709_23_1759225491","1408428086_649033518_23_1759225477"],
 limitedFrontage:true,
 floors:part=>part.height>4?2:1,
};
export const lowTwo=surveyedHouse(source,facade);
