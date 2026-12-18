import source from "./nw-eighteen-green-ridge.json";
import {surveyedHouse,type HouseReview,type ReviewedWall} from "../../../construction/surveyed-house";
import {field,bank} from "../../../construction/registered-openings";
const obs=["1408387421_648988785_23_1759223517","1408388829_648986236_23_1759223512"] as const;
function upperWall(w:ReviewedWall):number{
 const L=w.length;
 if(w.outward[0]>.61&&w.outward[1]>.30&&w.h>4.7&&L>7){
   field(w,"greenEaveReflection","weatheredGreenRoof",L*.06,L*.93,w.h-.26,w.h-.108,.029);
   return bank(w,{id:"onePartlySeenUpperPane",centre:L*.47,width:1.48,centreY:4.49,height:1.07,panes:2});
 }
 return 0;
}
const review:HouseReview={
 displayNote:"зелёный скат над кирпичом",
 description:"Северо-западный №18. Две новые для этого контура линии взгляда подтверждают тёмно-зелёную крышу над тёплым кирпичом. Точный нижний фасад закрыт деревьями. Карта не задаёт высоту: исходный режим сохраняет только контур, объём — оценка по фото.",
 unobserved:{family:"plain",wall:"russet",detail:"deepBrick",bayM:4.9},
 fronts:{east:{family:"plain",wall:"rust",detail:"weatheredGreenRoof",bayM:4.7}},
 sightings:obs,limitedFrontage:true,facadeEvidence:"two aligned public roof views and a partly visible upper pane; lower elevations neutral",
 floors:()=>2,photographedRoof:{[source.group]:{sourceHeightM:0,eaveM:5.38,ridgeM:7.72,approximateRangeM:[6.85,9.05],
   across:[Math.cos(-.832),Math.sin(-.832)],material:"weatheredGreenRoof",stationIds:obs,atticLights:false}},
 buildObservedWall:upperWall,
};
export const northwestEighteenGreenRidge=surveyedHouse(source,review);
