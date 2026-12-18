import source from "./east-six.json";
import type {HouseReview} from "../../../construction/surveyed-house";
import {eastResidence} from "./east-lod";

/** Source group 105904287. The long slab has subdued grey construction stock, rather than the red or peach of its neighbors. The good southern street oblique shows compact white bays between ordinary windows.
 * Facade trim is assembled procedurally; reference pixels are never a material. */
const profile:HouseReview={
  description:"Дом №6: длинный пятиэтажный корпус с серо-бежевыми наружными плитами, небольшими окнами и узкими рядами белых лоджий. Сохранены исходные изломы обоих тайлов.",
  unobserved:{family:"plain",bayM:3.55,wall:"pale",detail:"baseGray"},
  fronts:{
    south:{family:"ochre-columns",bayM:5.4,wall:"pale",detail:"chalk"},
    west:{family:"plain",bayM:3.6,wall:"baseGray",detail:"pale"},
  },
  streetPlinth:"russet",
  floors:()=>5,
  sightings:["1408443363_649036628_23_1691909646","1408441967_649038615_23_1691909415","1408431391_649025984_23_1691909208"],
};

/** This fixed address owns one external mesh builder, independent of neighbors. */
export const houseEastSix=eastResidence(source,profile);
