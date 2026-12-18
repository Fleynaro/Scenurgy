import source from "./small-log-top.json";
import {ordinaryExterior} from "../../../construction/ordinary-exterior";
import type {ReviewedWall} from "../../../construction/surveyed-house";
const observations=["1408388829_648986236_23_1759223512","1408390404_648983653_23_1759223508"] as const;
function courses(w:ReviewedWall):number{
 const L=w.length;
 if(w.outward[1]>.72&&w.outward[0]<-.3)return 0;
 if(w.h<2.4)for(let i=0,y=w.plinth+.095;y<w.h-.08;y+=w.lod==="far"?.34:.186,i++){
   if(w.lod==="far")w.rect("distantLogJoin."+i,"timberCourseSeam","deepBrick",.045,L-.045,y-.018,y+.017,.027);
   else w.bowedCourse?.("visibleLog."+i,"curvedTimberCourse",i%3===0?"shopWalnut":"bark",.051,L-.051,y,.165,.057);
 }
 if(w.h<2.4)w.box("eaveRail","weatheredTimber","shopWalnut",L*.5,w.h-.085,L,.12,.105);
 return 0;
}
export const smallLogTop=ordinaryExterior(source,"низкий наружный сруб",{
 description:"На двух открытых линиях зрения видны горизонтальный брус, тёмные крутые плоскости и более пологий низ ската. Карта даёт габарит в плане и высокий условный объём 6 м; видимая верхняя кромка около 3,6 м. Нет внутренних деталей и схем подхода.",
 unobserved:{family:"plain",wall:"shopWalnut",detail:"bark",bayM:4.6},
 fronts:{},sightings:observations,limitedFrontage:true,facadeEvidence:"two exposed timber-and-roof views; only observed exterior courses",
 floors:()=>1,streetPlinth:"pavement",
 photographedRoof:{[source.group]:{sourceHeightM:6,eaveM:1.86,ridgeM:3.56,approximateRangeM:[3.12,4.05],across:[Math.cos(-.740),Math.sin(-.740)],
   material:"roof",atticLights:false,shoulder:{fraction:.22,heightM:2.05},stationIds:observations}},
 buildObservedWall:courses,
});
