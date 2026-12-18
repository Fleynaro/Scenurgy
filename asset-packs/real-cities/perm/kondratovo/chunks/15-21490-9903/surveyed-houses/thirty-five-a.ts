import source from "./thirty-five-a.json";
import {surveyedHouse,type HouseReview} from "../../../construction/surveyed-house";
const design:HouseReview={
 description:"Дом 35А: повернутый отдельный корпус с узкими красноватыми кирпичными поясами, обычными окнами и полной архивной формой.",
 unobserved:{family:"plain",bayM:3.68,wall:"warmBrick",detail:"russet"},
 fronts:{east:{family:"brick-pier",bayM:4.08,wall:"warmBrick",detail:"russet"},north:{family:"brick-pier",bayM:4.04,wall:"honey",detail:"russet"},south:{family:"plain",bayM:5.44,wall:"russet",detail:"darkBrick"}},
 sightings:["1408389861_649016070_23_1691911503","1408388035_649012320_23_1691911530"],
};
export const houseThirtyFiveA=surveyedHouse(source,design);
