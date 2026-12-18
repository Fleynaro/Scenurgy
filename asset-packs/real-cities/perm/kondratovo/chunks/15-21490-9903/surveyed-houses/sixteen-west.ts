import source from "./sixteen-west.json";
import {surveyedHouse,type HouseReview} from "../../../construction/surveyed-house";
const design:HouseReview={
 description:"Дом 16: охристая кладка, широкий тёмный верх, выступающие лоджии и отдельная красная глухая грань. Фасады оценены по панорамам, высота по карте.",
 unobserved:{family:"plain",bayM:3.68,wall:"warmBrick",detail:"russet"},
 fronts:{west:{family:"ochre-columns",bayM:4.65,wall:"goldBrick",detail:"darkBrick"},north:{family:"plain",bayM:4.05,wall:"honey",detail:"deepBrick"},south:{family:"plain",bayM:5,wall:"russet",detail:"darkBrick"}},
 sightings:["1408394317_649012802_23_1759223663","1408393076_649020763_23_1759223640"],
};
export const houseSixteen=surveyedHouse(source,design);
