import source from "./east-six.json";
import type {HouseReview} from "../../../construction/surveyed-house";
import {eastResidence} from "./east-lod";
import {drawSixObservedWall} from "./east-six-observed";

/** Source group 105904287. One continuous 15 m precast slab. The quiet
 * street facade and more deeply glazed courtyard side are different designs.
 * No station imagery, generated parking or inferred ground plan in this card. */
const profile:HouseReview={
  description:"Дом №6: длинная пятиэтажка из серо-бежевых панелей. Со стороны улицы ряд обычных окон прерывают узкие лоджии, во дворе двойные остеклённые галереи чередуются с лестничными окнами. Сохранены восемь картографических входов и исходная высота.",
  unobserved:{family:"plain",bayM:3.5,wall:"panelConcrete",detail:"baseGray"},
  fronts:{},
  streetPlinth:"salmonPanel",
  floors:()=>5,
  // Three characteristic viewpoints in the card, additional checks in the
  // owner's evidence note. Panorama view alone enables the measured pattern.
  sightings:["1408434242_649034068_23_1759225466","1408443542_649034842_23_1759225450","1408442987_649030711_23_1691909263"],
  buildObservedWall:drawSixObservedWall,
};

export const houseEastSix=eastResidence(source,profile);
