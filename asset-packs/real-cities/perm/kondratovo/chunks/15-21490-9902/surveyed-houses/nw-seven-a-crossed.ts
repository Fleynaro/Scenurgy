import source from "./nw-seven-a-crossed.json";
import {surveyedHouse,type HouseReview,type ReviewedWall} from "../../../construction/surveyed-house";
import {bank,field} from "../../../construction/registered-openings";
const observations=["1408394710_648979409_23_1759223498","1408397448_648978454_23_1759223495","1408390404_648983653_23_1759223508"] as const;
const MAIN="2048267010",LOW="6987490820";
function wall(w:ReviewedWall):number{
 const L=w.length;
 if(w.partId!==MAIN){
   field(w,"lowerWarmBrick","warmBrick",0,L,w.plinth,w.h);
   field(w,"lowerEaveShadow","deepBrick",0,L,w.h-.25,w.h,.025);
   if(w.partId===LOW&&L>4&&w.outward[0]>.65){
      let n=0;for(const [i,x] of [.24,.69].entries())
        n+=bank(w,{id:"smallBasePane."+i,centre:L*x,width:.92,centreY:2.05,height:.63,panes:1});
      return n;
   }
   return 0;
 }
 if(w.outward[0]<.35&&w.outward[1]>.3)return 0; // rear still screened
 field(w,"masonryLowerCourse","warmBrick",0,L,w.plinth,w.h);
 for(const [i,y] of [3.44,6.18].entries())if(y+.15<w.h)
   field(w,"darkMasonryBelt."+i,"deepBrick",0,L,y,y+.14,.035);
 if(L<2.9)return 0;
 let n=0;
 for(const [j,mid] of (L>7?[.24,.67]:[.53]).entries()){
   const x=L*mid,ww=Math.min(1.54,L*.29);
   if(w.h>4.9) n+=bank(w,{id:"highRecess."+j,centre:x,width:ww,centreY:w.h>6.1?5.05:4.12,height:1.51,panes:2,depth:.092});
   if(w.partId===MAIN&&w.outward[1]<-.40)n+=bank(w,{id:"lowerSideRecess."+j,centre:x-.13,width:ww*.82,centreY:2.02,height:1.37,panes:2});
 }
 return n;
}
const across=[Math.cos(.296),Math.sin(.296)] as const;
const design:HouseReview={
 displayNote:"охристый дом под перекрёстными скатами",
 description:"№7А: тёмная основная вальма пересечена видимым уличным фронтоном, ниже своя кровля у вынесенной части. Три исходных объёма сохранены. Выведены наблюдаемые тёмные пояса и форма верхнего плана, не нижние проходы за ограждением.",
 unobserved:{family:"plain",wall:"warmBrick",detail:"deepBrick",bayM:4.53},fronts:{},sightings:observations,
 limitedFrontage:true,facadeEvidence:"three public opposed roof and masonry views; entrances and screened lower walls not reconstructed",
 floors:p=>p.id===MAIN?2:1,photographedRoof:{
   [MAIN]:{sourceHeightM:6,eaveM:7.05,ridgeM:10.84,approximateRangeM:[9.7,12.1],across,material:"roof",stationIds:observations,
      crossWing:{center:.32,halfWidthM:3.20,mainHipRunM:4.30,peakM:9.47,roundedLight:true}},
   [LOW]:{sourceHeightM:3,eaveM:3.13,ridgeM:4.63,approximateRangeM:[4.07,5.21],across,material:"roof",stationIds:observations,
      dutchHip:{runM:2.15,at:"northward"}},
 },buildObservedWall:wall,
};
export const northwestSevenACrossed=surveyedHouse(source,design);
