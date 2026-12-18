import source from "./four-east.json";
import {surveyedHouse,type HouseReview} from "../../../construction/surveyed-house";
const design:HouseReview={
 description:"Восточный дом 4, отдельный от длинного №4 на Карла Маркса. Светлый кирпич, плоская кровля и открытые металлические балконы, не остеклённые лоджии.",
 unobserved:{family:"plain",bayM:3.3,wall:"pale",detail:"sill"},
 fronts:{north:{family:"open-balcony",bayM:3.75,wall:"pale",detail:"warmBrick"},
    south:{family:"open-balcony",bayM:3.87,wall:"pale",detail:"warmBrick"},
    east:{family:"open-balcony",bayM:3.63,wall:"pale",detail:"warmBrick"}},
 sightings:["1408430991_648998318_23_1691911008","1408423505_649003831_23_1691910388"],
 floors:()=>5,
};
export const houseFourEast=surveyedHouse(source,design);
