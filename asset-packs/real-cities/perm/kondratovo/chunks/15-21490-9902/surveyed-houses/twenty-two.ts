import {southPassageEnd} from "./twenty-two-south-end";
import source from "./twenty-two.json";
import {surveyedHouse,type HouseReview} from "../../../construction/surveyed-house";
/** №22: pale ochre body, broad cocoa-glazed gallery blocks on its west, mixed muted-clay patches on the observed return. */
const façade:HouseReview={
  overlappingExteriorParts:true, // The archive puts two elevations on the same north wall up to 24 m.
  description:"Дом 22: семь исходных объёмов, широкое остекление на тёмных полях и отдельная пёстрая кирпичная секция. Высоты из карты.",
  unobserved:{family:"plain",bayM:3.9,wall:"warmBrick",detail:"umber"},
  fronts:{west:{family:"cocoa-gallery",bayM:5.35,wall:"warmBrick",detail:"darkBrick"},
    south:{family:"cocoa-gallery",bayM:5,wall:"goldBrick",detail:"deepBrick"},
    east:{family:"warm-patchwork",bayM:3.6,wall:"honey",detail:"warmBand"},
    north:{family:"warm-patchwork",bayM:4.15,wall:"honey",detail:"warmBand"}},
  buildObservedWall:southPassageEnd,
  sightings:["1408387421_649003663_23_1691911381","1408388459_649003719_23_1691911385","1408390523_649004202_23_1691911463","1408385983_649003034_23_1759223544","1408399339_648996319_23_1759223920","1408393714_648999317_23_1691911440"],
};
export const houseTwentyTwo=surveyedHouse(source,façade);
