import source from "./nine-south.json";
import {surveyedHouse,type HouseReview} from "../../../construction/surveyed-house";
const design:HouseReview={
 description:"Дом 9: белёные полосы по красному кирпичу, узкие высокие застеклённые балконы; дальняя сторона закрыта деревьями.",
 unobserved:{family:"plain",bayM:3.5,wall:"russet",detail:"warmBand"},
 fronts:{east:{family:"two-tone",bayM:3.9,wall:"russet",detail:"warmBand"},
    south:{family:"two-tone",bayM:3.63,wall:"russet",detail:"warmBand"}},
 sightings:["1408415452_649019921_23_1691909055","1408408413_649015093_23_1759225627"],
 floors:()=>4,limitedFrontage:true,
};
export const houseNineSouth=surveyedHouse(source,design);
