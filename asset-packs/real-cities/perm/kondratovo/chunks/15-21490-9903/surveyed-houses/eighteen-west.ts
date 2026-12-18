import source from "./eighteen-west.json";
import {surveyedHouse,type HouseReview} from "../../../construction/surveyed-house";
const design:HouseReview={
 description:"Дом 18: широкие кофейные галереи одной стороны, узкие вертикальные лоджии на углу и жёлтая торцевая кладка.",
 unobserved:{family:"plain",bayM:3.68,wall:"warmBrick",detail:"russet"},
 fronts:{east:{family:"ochre-columns",bayM:4.35,wall:"goldBrick",detail:"deepBrick"},west:{family:"cocoa-gallery",bayM:5.12,wall:"honey",detail:"darkBrick"},north:{family:"plain",bayM:4.43,wall:"honey",detail:"warmBand"}},
 sightings:["1408394621_649009804_23_1759223672","1408388495_649012387_23_1691911531"],
};
export const houseEighteen=surveyedHouse(source,design);
