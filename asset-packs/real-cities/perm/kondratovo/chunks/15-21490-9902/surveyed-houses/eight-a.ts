import {photographedEightA} from "../north-central-draft/eight-a-elevation";
import source from "./eight-a.json";
import {surveyedHouse,type HouseReview} from "../../../construction/surveyed-house";
/** №8А: long, pale brick with four enclosed russet balcony courses and striped red rendered street base, not the independently owned №8. */
const façade:HouseReview={
  description:"Дом 8А: светлые торцы с поясами, выступающие красные лоджии, кирпичный первый этаж. Высота пока по карте; невидимые части условны.",
  unobserved:{family:"plain",bayM:3.2,wall:"pale",detail:"chalk"},
  fronts:{west:{family:"russet-loggia",bayM:4.7,wall:"pale",detail:"russet"},
    east:{family:"russet-loggia",bayM:4.25,wall:"pale",detail:"russet"},
    south:{family:"russet-loggia",bayM:7.2,wall:"pale",detail:"chalk"}},
  sightings:["1408409850_648990065_23_1759223876","1408415159_648991805_23_1691910457","1408415565_648982115_23_1691910735"],
  floors:()=>5,streetPlinth:"baseGray",
};
export const houseEightA=photographedEightA(surveyedHouse(source,façade),façade);
