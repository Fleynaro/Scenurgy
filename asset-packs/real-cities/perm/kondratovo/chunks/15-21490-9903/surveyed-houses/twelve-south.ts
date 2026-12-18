import source from "./twelve-south.json";
import {buildTwelveCourtObservedWall,no12CourtEvidence} from "./twelve-south-observed-court";
import {surveyedHouse,type HouseReview} from "../../../construction/surveyed-house";
/** The observed courtyard has pale isolated bays; the contrasting long rows
 * belong to the outer gray end, not to each wall around the entire yard. */
const facade:HouseReview={
 description:"Южный дом 12: светлый серый кирпич во дворе, широкий глухой угол и серые остеклённые лоджии снаружи. Реальный ломаный контур без выравнивания.",
 unobserved:{family:"plain",bayM:3.55,wall:"panelConcrete",detail:"seamConcrete"},
 fronts:{
   west:{family:"cocoa-gallery",bayM:4.90,wall:"panelConcrete",detail:"seamConcrete"},
   north:{family:"plain",bayM:5.6,wall:"panelConcrete",detail:"baseGray"},
   east:{family:"plain",bayM:3.62,wall:"pale",detail:"sill"},
 },
 sightings:[...no12CourtEvidence.stations,"1408415452_649019921_23_1691909055","1408412057_649022638_23_1691909076"],
 buildObservedWall:buildTwelveCourtObservedWall,facadeEvidence:no12CourtEvidence.coverage,
 floors:()=>5,
};
export const houseTwelveSouth=surveyedHouse(source,facade);
