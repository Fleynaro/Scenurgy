import source from "./nw-seven-brick.json";
import {surveyedHouse,type HouseReview,type ReviewedWall} from "../../../construction/surveyed-house";
import {bank,field} from "../../../construction/registered-openings";
const observations=["1408394710_648979409_23_1759223498","1408390404_648983653_23_1759223508"] as const;
function facade(w:ReviewedWall):number{
 const L=w.length;
 if(w.outward[1]>-.22||L<3.7)return 0;
 field(w,"publicRedFront","rust",0,L,w.plinth,w.h);
 field(w,"quietMidlightCourse","warmBand",0,L,3.25,3.40,.039);
 let n=0;
 for(const [i,x] of [.21,.53,.79].entries()){
   n+=bank(w,{id:"paleLowerSash."+i,centre:L*x,width:1.18,centreY:1.67,height:1.37,panes:2});
   n+=bank(w,{id:"paleUpperSash."+i,centre:L*x,width:1.32,centreY:4.35,height:1.53,panes:2});
 }
 return n;
}
const review:HouseReview={
 displayNote:"северо-запад · два уровня кирпича",
 description:"Отдельный №7: улица показывает два ряда светлых окон в красной кладке и тёмный двускатный верх. Вторая точка подтверждает только контур крыши за зеленью; её скрытый фасад намеренно оставлен нейтральным. Источник высоту не даёт, исходный план не изменён.",
 unobserved:{family:"plain",wall:"russet",detail:"deepBrick",bayM:4.69},fronts:{},sightings:observations,
 limitedFrontage:true,facadeEvidence:"one clear public brick face and a second partially visible roof; hidden elevations neutral",
 floors:()=>2,photographedRoof:{[source.group]:{sourceHeightM:0,eaveM:5.97,ridgeM:9.12,approximateRangeM:[8.25,10.10],
  across:[Math.cos(-.40),Math.sin(-.40)],material:"roof",stationIds:observations,atticLights:false}},
 buildObservedWall:facade,
};
export const northwestSevenBrick=surveyedHouse(source,review);
