import source from "./east-one.json";
import type {HouseReview} from "../../../construction/surveyed-house";
import {eastResidence} from "./east-lod";

/** Source group 105867642. Long coral wall with clear white banded loggias in the wide south crop; the closer north stations show the same exterior stock through foliage.
 * Facade trim is assembled procedurally; reference pixels are never a material. */
const profile:HouseReview={
  description:"Дом №1: длинный терракотовый корпус. Белые протяжённые застеклённые лоджии чередуются с плоскими красными участками; архивный плоский верх и отдельный низкий пояс.",
  unobserved:{family:"plain",bayM:3.75,wall:"russet",detail:"pale"},
  fronts:{
    north:{family:"cocoa-gallery",bayM:6,wall:"russet",detail:"chalk"},
    south:{family:"cocoa-gallery",bayM:6.55,wall:"russet",detail:"chalk"},
  },
  streetPlinth:"deepBrick",
  floors:()=>5,
  sightings:["1408448129_649036931_23_1691909671","1408447043_649036863_23_1691909665","1408449913_649042488_23_1691909451"],
};

/** This fixed address owns one external mesh builder, independent of neighbors. */
export const houseEastOne=eastResidence(source,profile);
