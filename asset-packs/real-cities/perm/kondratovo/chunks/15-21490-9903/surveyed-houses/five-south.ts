import source from "./five-south.json";
import {buildFiveSouthObservedWall,no5SouthEvidence} from "./five-south-observed-front";
import {surveyedHouse,type HouseReview} from "../../../construction/surveyed-house";
const design:HouseReview={
 description:"Дом 5: серо-бежевый бетон, видимые межпанельные швы и по одному узкому окну в ячейке. Скрытый дворовой фасад приблизителен.",
 unobserved:{family:"pale-panel",bayM:4.9,wall:"panelConcrete",detail:"seamConcrete"},
 fronts:{west:{family:"pale-panel",bayM:4.75,wall:"panelConcrete",detail:"seamConcrete"},
    north:{family:"pale-panel",bayM:4.6,wall:"panelConcrete",detail:"seamConcrete"},
    south:{family:"pale-panel",bayM:4.2,wall:"panelConcrete",detail:"seamConcrete"}},
 sightings:[...no5SouthEvidence.stations,"1408417527_649010209_23_1759224142"],
 buildObservedWall:buildFiveSouthObservedWall,facadeEvidence:no5SouthEvidence.coverage,
 floors:()=>5,limitedFrontage:true,
};
export const houseFiveSouth=surveyedHouse(source,design);
