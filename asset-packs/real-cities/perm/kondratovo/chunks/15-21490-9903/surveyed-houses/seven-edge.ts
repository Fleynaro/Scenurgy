import source from "./seven-edge.json";
import {surveyedHouse,type HouseReview} from "../../../construction/surveyed-house";
/** Separate public block from Karl Marx №7. A low simple eave, three
 * residential courses, metal gable and modest unglazed roof fittings. */
const facade:HouseReview={
 description:"Юго-восточный дом 7: три светлых жилых этажа и пологая серая двускатная крыша. Это другой дом, не №7 на предыдущем участке.",
 unobserved:{family:"plain",bayM:3.35,wall:"chalk",detail:"seamConcrete"},
 fronts:{
   east:{family:"cocoa-gallery",bayM:4.2,wall:"chalk",detail:"baseGray"},
   south:{family:"open-balcony",bayM:3.80,wall:"chalk",detail:"sill"},
 },
 sightings:["1408435924_649042376_23_1691909585","1408437785_649040714_23_1691909594"],
 floors:()=>3,
 photographedRoof:{"105869863":{
    sourceHeightM:12,eaveM:9.45,ridgeM:12,approximateRangeM:[10.5,13.5],across:[.999725,-.023437],material:"fadedZincRoof",
    stationIds:["1408435924_649042376_23_1691909585","1408437785_649040714_23_1691909594"],
 }},
};
export const houseSevenEdge=surveyedHouse(source,facade);
