import source from "./two-south.json";
import {surveyedHouse,type HouseReview} from "../../../construction/surveyed-house";
const design:HouseReview={
 description:"Дом 2: Г-образный корпус с плоской кровлей и широкими рядами серого остекления с уличной стороны. Светлый внутренний угол по дворовой панораме.",
 unobserved:{family:"plain",bayM:3.7,wall:"pale",detail:"baseGray"},
 fronts:{west:{family:"cocoa-gallery",bayM:5.04,wall:"panelConcrete",detail:"baseGray"},
    east:{family:"plain",bayM:3.72,wall:"pale",detail:"chalk"},
    south:{family:"cocoa-gallery",bayM:4.95,wall:"panelConcrete",detail:"pale"},
    north:{family:"plain",bayM:3.55,wall:"pale",detail:"baseGray"}},
 sightings:["1408407768_649024187_23_1759225522","1408414777_649021773_23_1691909063"],
 floors:()=>5,
};
export const houseTwoSouth=surveyedHouse(source,design);
