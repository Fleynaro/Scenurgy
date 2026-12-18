import source from "./nw-seventeen-siding.json";
import {surveyedHouse,type HouseReview,type ReviewedWall} from "../../../construction/surveyed-house";
import {bank,field} from "../../../construction/registered-openings";
const obs=["1408387421_648988785_23_1759223517","1408388829_648986236_23_1759223512"] as const;
function wall(w:ReviewedWall):number{
 const L=w.length,gabledPublicEnd=w.outward[0]>.62&&w.outward[1]>.42;
 const seen=gabledPublicEnd||w.outward[1]<-.4;
 const ordinaryPhotoMode=w.h>4.5;
 if(!seen||!ordinaryPhotoMode)return 0;
 field(w,"beigeSidingSkin","creamSlat",0,L,w.plinth,w.h);
 if(w.lod!=="far")for(let y=w.plinth+.115,i=0;y<w.h-.05;y+=w.lod==="near"?.185:.369,i++){
   field(w,"sidingLaps."+i,"warmBand",0,L,y,y+.019,.025);
 }
 if(gabledPublicEnd){
  const c=L*.61,wid=Math.min(3.59,L*.39);
  w.box("shallowBoxBalcony","paintedTimberBalcony","creamSlat",c,3.40,wid,1.10,.61);
  w.box("balconyTopTrim","balconyDrip","sill",c,3.97,wid+.08,.085,.635);
  return bank(w,{id:"glazingAboveBox",centre:c,width:wid*.65,centreY:4.37,height:.73,panes:2})+
      bank(w,{id:"tallPaneBelowBox",centre:c-.12,width:1.60,centreY:1.73,height:1.39,panes:2});
 }
 let n=0;
 for(const [i,x] of [.22,.63].entries()){
   n+=bank(w,{id:"streetUpperPair."+i,centre:L*x,width:1.24,centreY:4.12,height:1.35,panes:2});
   n+=bank(w,{id:"matchingLowerPair."+i,centre:L*x,width:1.17,centreY:1.68,height:1.29,panes:2});
 }
 return n;
}
const design:HouseReview={
 displayNote:"северо-запад · светлый фронтон",
 description:"Другой №17: два ракурса видят бежевый сайдинг, спокойный двускатный профиль и глухой короб балкона с остеклением выше. Высоты в исходнике нет: в исходном режиме показан план, в проверочном фотопрофиле — приближённый объём. Скрытые фасады не домысливаем до окон.",
 unobserved:{family:"plain",wall:"creamSlat",detail:"warmBand",bayM:4.35},fronts:{},streetPlinth:"stone",sightings:obs,
 limitedFrontage:true,facadeEvidence:"two visible sides; height estimated from matching front and side planes, not supplied by archive",
 floors:()=>2,photographedRoof:{[source.group]:{sourceHeightM:0,eaveM:5.47,ridgeM:7.67,
   approximateRangeM:[7.1,8.35],across:[Math.cos(-.80),Math.sin(-.80)],material:"roof",stationIds:obs,atticLights:false}},
 buildObservedWall:wall,
};
export const northwestSeventeenSiding=surveyedHouse(source,design);
