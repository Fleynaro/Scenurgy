import source from "./nine-south.json";
import {buildNineHistoricEnds,nineGableReview,no9StreetEvidence} from "./nine-south-observed-street";
import {surveyedHouse,type HouseReview} from "../../../construction/surveyed-house";
const design:HouseReview={
 description:"Дом 9: белёные полосы по красному кирпичу, узкие высокие застеклённые балконы; дальняя сторона закрыта деревьями.",
 unobserved:{family:"plain",bayM:3.5,wall:"russet",detail:"warmBand"},
 fronts:{east:{family:"two-tone",bayM:3.9,wall:"russet",detail:"warmBand"},
    south:{family:"two-tone",bayM:3.63,wall:"russet",detail:"warmBand"}},
 sightings:no9StreetEvidence.stations,
 photographedRoof:{"105869731":nineGableReview},buildObservedWall:buildNineHistoricEnds,facadeEvidence:no9StreetEvidence.coverage,
 floors:()=>4,limitedFrontage:true,
};
export const houseNineSouth=surveyedHouse(source,design);
