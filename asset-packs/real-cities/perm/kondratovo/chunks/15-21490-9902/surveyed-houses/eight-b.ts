import source from "./eight-b.json";
import {photographedEightB} from "../north-central-draft/eight-b-elevation";
import {surveyedHouse,type HouseReview} from "../../../construction/surveyed-house";
/** №8Б: wider russet vertical piers and two thin horizontal upper courses, visibly not the long №8А commercial facade. */
const façade:HouseReview={
  description:"Дом 8Б: красные простенки между широких окон, светлый кирпич и пояса наверху. Непроверенные дворовые плоскости и высота пока предварительные.",
  unobserved:{family:"plain",bayM:3.4,wall:"pale",detail:"russet"},
  fronts:{west:{family:"red-rhythm",bayM:4.1,wall:"pale",detail:"russet"},
    south:{family:"red-rhythm",bayM:4.45,wall:"pale",detail:"russet"}},
  sightings:["1408413871_648990009_23_1691910466","1408414276_648985832_23_1691910524"],
  streetPlinth:"baseGray",
};
export const houseEightB=photographedEightB(surveyedHouse(source,façade),façade);
