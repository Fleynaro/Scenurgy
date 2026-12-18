import source from "./east-five.json";
import type {HouseReview} from "../../../construction/surveyed-house";
import {eastResidence} from "./east-lod";

/** Source group 105875239. The east courtyard photos confirm peach colored panel bays and significant white enclosed projections; leave masked wall finishes plausible, not surveyed.
 * Facade trim is assembled procedurally; reference pixels are never a material. */
const profile:HouseReview={
  description:"Дом №5: персиковые панели во дворе, белые выступающие лоджии и тёплый низ. Угловой план следует обеим частям карты, не габаритному прямоугольнику.",
  unobserved:{family:"plain",bayM:3.62,wall:"warmBrick",detail:"chalk"},
  fronts:{
    east:{family:"ochre-columns",bayM:4.95,wall:"warmBrick",detail:"chalk"},
    north:{family:"ochre-columns",bayM:4.8,wall:"warmBrick",detail:"chalk"},
  },
  streetPlinth:"warmBand",
  floors:()=>5,
  sightings:["1408434827_649042320_23_1691909582","1408435924_649042376_23_1691909585","1408437785_649040714_23_1691909594"],
};

/** This fixed address owns one external mesh builder, independent of neighbors. */
export const houseEastFive=eastResidence(source,profile);
