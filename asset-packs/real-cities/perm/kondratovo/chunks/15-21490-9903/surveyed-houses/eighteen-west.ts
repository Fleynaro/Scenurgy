import source from "./eighteen-west.json";
import {surveyedHouse,type HouseReview} from "../../../construction/surveyed-house";
import {drawEighteenSouthFace} from "./eighteen-south-observed";
import {observedEighteenDoor,paintEighteenEntry} from "./eighteen-east-entry";
const publicDoor=observedEighteenDoor(source);
const design:HouseReview={
 buildObservedWall:w=>{paintEighteenEntry(w,publicDoor.u);return drawEighteenSouthFace(w);},
 description:"Дом 18: широкие кофейные галереи одной стороны, узкие вертикальные лоджии на углу и жёлтая торцевая кладка.",
 unobserved:{family:"plain",bayM:3.68,wall:"warmBrick",detail:"russet"},
 fronts:{east:{family:"ochre-columns",bayM:4.35,wall:"goldBrick",detail:"deepBrick"},west:{family:"cocoa-gallery",bayM:5.12,wall:"honey",detail:"darkBrick"},north:{family:"plain",bayM:4.43,wall:"honey",detail:"warmBand"}},
 sightings:["1408394621_649009804_23_1759223672","1408388495_649012387_23_1691911531","1408392265_649020471_23_1759223636","1408393076_649020763_23_1759223640","1408393452_649018764_23_1759223647","1408394066_649015811_23_1759223655","1408394317_649012802_23_1759223663"],
};
export const houseEighteen=surveyedHouse(publicDoor.source,design);
