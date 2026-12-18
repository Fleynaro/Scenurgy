import source from "./eight-west.json";
import {surveyedHouse,type HouseReview} from "../../../construction/surveyed-house";
/** Western №8: three separate source tiers, steady broad galleries west and smaller individual ochre projections on its other face. */
const façade:HouseReview={
  description:"Западный дом 8: три архивных объёма, шоколадные вертикали, охристый кирпич и разные раскрытия лоджий с двух сторон. Не северный дом 8.",
  unobserved:{family:"plain",bayM:3.5,wall:"goldBrick",detail:"umber"},
  fronts:{west:{family:"ochre-columns",bayM:4.55,wall:"honey",detail:"darkBrick"},
    east:{family:"cocoa-gallery",bayM:5.5,wall:"warmBrick",detail:"darkBrick"},
    south:{family:"plain",bayM:4.4,wall:"warmBrick",detail:"honey"}},
  sightings:["1408394317_649012802_23_1759223663","1408400879_649004797_23_1759224199","1408390260_649008929_23_1691911481"],
};
export const houseEightWest=surveyedHouse(source,façade);
