import source from "./east-three-a.json";
import type {HouseReview} from "../../../construction/surveyed-house";
import {eastResidence} from "./east-lod";

/** Source group 105898418. A short pale panel block with off-white projecting bays and occasional brown glazing. The two distinct obliques show verified details on the north and east returns.
 * Facade trim is assembled procedurally; reference pixels are never a material. */
const profile:HouseReview={
  description:"Дом №3А: светлые плиты, более тёмные оконные ограждения и сгруппированные застеклённые лоджии. Вид со двора подтверждает пятиэтажный ритм.",
  unobserved:{family:"plain",bayM:3.52,wall:"pale",detail:"stone"},
  fronts:{
    north:{family:"ochre-columns",bayM:4.5,wall:"pale",detail:"chalk"},
    east:{family:"cocoa-gallery",bayM:4.9,wall:"pale",detail:"umber"},
  },
  streetPlinth:"russet",
  floors:()=>5,
  sightings:["1408441711_649041478_23_1691909422","1408446095_649042376_23_1691909440","1408441806_649039861_23_1691909418"],
};

/** This fixed address owns one external mesh builder, independent of neighbors. */
export const houseEastThreeA=eastResidence(source,profile);
