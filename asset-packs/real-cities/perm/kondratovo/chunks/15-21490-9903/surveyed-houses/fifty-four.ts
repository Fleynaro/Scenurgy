import source from "./fifty-four.json";
import {surveyedHouse,type HouseReview} from "../../../construction/surveyed-house";
const design:HouseReview={
 description:"Малоэтажный дом 54: красный наружный кирпич и зелёная двускатная крыша. План берётся из карты; относительная форма и примерная высота конька проверены по двум уличным видам.",
 unobserved:{family:"plain",bayM:3.68,wall:"warmBrick",detail:"russet"},
 fronts:{east:{family:"plain",bayM:3.74,wall:"russet",detail:"darkBrick"},west:{family:"plain",bayM:3.74,wall:"russet",detail:"darkBrick"},north:{family:"plain",bayM:3.74,wall:"russet",detail:"darkBrick"},south:{family:"plain",bayM:3.74,wall:"russet",detail:"darkBrick"}},
 sightings:["1408393076_649020763_23_1759223640","1408389861_649016070_23_1691911503"],
 // Both street views place the eave well below the ridge. The contrast
 // implies a rise around 4.5–5.5m; local camera-to-ground delta is unresolved.
 floors:()=>1,
 photographedRoof:{
   "1580486834":{sourceHeightM:6,eaveM:4.65,ridgeM:9.35,approximateRangeM:[8,11],
     across:[1,0],material:"weatheredGreenRoof",
     stationIds:["1408393076_649020763_23_1759223640","1408389861_649016070_23_1691911503"]}
 },

};
export const houseFiftyFour=surveyedHouse(source,design);
