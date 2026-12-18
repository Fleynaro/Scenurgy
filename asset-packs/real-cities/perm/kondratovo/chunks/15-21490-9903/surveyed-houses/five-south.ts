import source from "./five-south.json";
import {surveyedHouse,type HouseReview} from "../../../construction/surveyed-house";
const design:HouseReview={
 description:"Дом 5: серо-бежевый бетон, видимые межпанельные швы и по одному узкому окну в ячейке. Скрытый дворовой фасад приблизителен.",
 unobserved:{family:"pale-panel",bayM:4.9,wall:"panelConcrete",detail:"seamConcrete"},
 fronts:{west:{family:"pale-panel",bayM:4.75,wall:"panelConcrete",detail:"seamConcrete"},
    north:{family:"pale-panel",bayM:4.6,wall:"panelConcrete",detail:"seamConcrete"},
    south:{family:"pale-panel",bayM:4.2,wall:"panelConcrete",detail:"seamConcrete"}},
 sightings:["1408413626_649018697_23_1759224290","1408417527_649010209_23_1759224142"],
 floors:()=>5,limitedFrontage:true,
};
export const houseFiveSouth=surveyedHouse(source,design);
