import {drawElevenPublicEnds,elevenPublicEnds} from "./eleven-public-ends";
import source from "./eleven-karl-marx.json";
import {surveyedHouse,type HouseReview,type ReviewedWall} from "../../../construction/surveyed-house";
import type {Ink} from "../../../../../construction/observed-model";

const MAIN="105859477", SHOP="1580514924";
const A="1408408413_649015093_23_1759225627";
const B="1408408013_649021133_23_1759225527";
const C="1408410554_649018506_23_1759224282";
const D="1408408729_649012196_23_1759225547";
const glass=["smokeGlass","skyGlass","glass2","curtain","glass3","glass"] as const;

/** East face at surveyed length, eight observed-looking upper courses above a
 * separate, shallow low commercial volume. All bays are clipped to the real
 * edge and keep their width in both height modes. No access details here. */
function frontage(w:ReviewedWall):number|undefined {
 if(w.outward[0]<.75||Math.abs(w.tangent[1])<.70||w.length<5) return;
 const cut=(z0:number,z1:number)=>{
   const U=(z0-w.northFrom)/w.tangent[1],V=(z1-w.northFrom)/w.tangent[1];
   return [Math.max(0,Math.min(U,V)),Math.min(w.length,Math.max(U,V))] as const;
 };
 let groups=0;
 if(w.partId===SHOP){
   // Three different showroom openings; the archive map records their shared
   // external wing but no facade, so only visible opaque glazing is restored.
   w.rect("lowPaint","commercialBrickBelt","warmBrick",0,w.length,w.plinth,w.h,.04);
   w.box("storeCornice","commercialCornice","goldBrick",w.length/2,2.74,w.length,.39,.46);
   for(const [i,[a,b,n]] of [[-215.8,-210.35,3],[-208.1,-201.6,4],[-199.9,-193.6,4],[-189.9,-182.15,5]].entries()){
     const [lo,hi]=cut(a!,b!);if(hi-lo<.12)continue;
     const width=(hi-lo)/n!;
     w.rect("showroom."+i+".frame","displayWindowFrame","frame",lo,hi,.68,2.22,.059);
     for(let p=0;p<n!;p++){
       const l=lo+p*width,r=lo+(p+1)*width;
       w.rect("showroom."+i+".pane."+p,"displayWindow","smokeGlass",l+.05,r-.047,.78,2.116,.073);
     }
     groups++;
   }
   return groups;
 }
 if(w.partId!==MAIN||w.length<26)return;
 // Author a measured vertical program with an unchanged 3m street volume: an
 // archival comparison compresses only living courses, not ground openings.
 const fit=(y:number)=>y<=4.8?y:4.8+(y-4.8)*(w.h-4.8)/(31.5-4.8);
 const stripe=(id:string,ink:Ink,z0:number,z1:number,bottom:number,top:number,d:number)=>{
   const [l,r]=cut(z0,z1);if(r-l>.08)
    w.rect(id,"observedBrickField",ink,l,r,fit(bottom),Math.min(w.h,fit(top)),d);
 };
 stripe("sandBody","warmBrick",-218.8,-177.3,w.plinth,31.5,.030);
 stripe("southCoffeeBand","darkBrick",-218.6,-211.6,3.18,12.2,.052);
 stripe("westBrownInset","deepBrick",-201.6,-194.75,3.22,19.3,.055);
 stripe("middleBrownInset","umber",-190.8,-186.4,3.16,18.5,.061);
 stripe("northRustBand","russet",-186.35,-177.4,3.12,22.85,.063);
 stripe("midBronze","honey",-209.0,-201.7,3.18,24.30,.064);
 const y=[6.30,9.29,12.30,15.38,18.38,21.44,24.49,27.83] as const;
 // Positions measured along the east wall in metres, never as pixels or full-
 // building repeated strips. A false repeating row spacing in the grey shell
 // was especially apparent in the distance down Karl Marx.
 const sets=[
   [-218.20,-212.35,6,.69,0,8],
   [-209.90,-208.36,2,.075,0,8],
   [-205.24,-202.26,3,.44,0,8],
   [-200.31,-198.80,2,.079,0,5],
   [-198.70,-192.58,6,.31,5,8],
   [-195.80,-191.95,4,.54,0,5],
   [-190.44,-188.91,2,.083,0,8],
   [-185.62,-184.04,2,.089,1,6],
   [-183.02,-177.87,5,.63,5,8],
 ] as const;
 for(const [g,[z0,z1,panes,dep,first,last]] of sets.entries()){
   const [a,b]=cut(z0,z1);if(b-a<.09)continue;
   for(let floor=first;floor<last;floor++){
     const Y=fit(y[floor]!),height=floor>=6?1.55:1.65;
     const width=b-a,u=(a+b)/2,id="eastObserved."+g+"."+floor;
     if(dep>.15&&w.lod!=="far"){
       w.box(id+".glazedReturn","enclosedBalcony","frame",u,Y,width,height,dep);
       w.box(id+".sill","windowSill","sill",u,Y-height/2-.061,width+.075,.113,dep+.08);
     }else w.rect(id+".frame","windowFrame","frame",a,b,Y-height/2,Y+height/2,.083);
     const count=w.lod==="far"?Math.min(panes,2):panes,depth=w.lod!=="far"&&dep>.15?dep+.012:.096;
     for(let k=0;k<count;k++)
       w.rect(id+".pane."+k,"windowPane",glass[(floor+g+3*k)%glass.length]!,
          a+width*k/count+.037,a+width*(k+1)/count-.038,Y-height/2+.067,Y+height/2-.064,depth);
     groups++;
   }
 }
 return groups;
}
const review:HouseReview={
 description:"Дом 11: уличная часть с остеклением, охристыми, кофейными и бордовыми полями. Основная верхняя отметка проверена по панорамам; исходная карта доступна отдельно. Только наружная архитектура.",
 unobserved:{family:"plain",bayM:3.58,wall:"warmBrick",detail:"umber"},
 fronts:{
   north:{family:"brick-pier",bayM:4.32,wall:"russet",detail:"warmBand"},
   south:{family:"cocoa-gallery",bayM:5.06,wall:"goldBrick",detail:"deepBrick"},
 },
 floors:part=>part.id===MAIN?8:Math.max(1,Math.floor(part.height/3)),
 sightings:[A,B,C,D],
 streetPlinth:"stone",
 calibratedFlat:{
  [MAIN]:{evidence:"multi-panorama-silhouette",sourceHeightM:21,visualHeightM:31.5,
    workingRangeM:[29.5,33.7],compared:[{station:A,roofM:30.9},{station:B,roofM:31.0},{station:C,roofM:32.1}]},
 },
 buildObservedWall:frontage,
};
const original=surveyedHouse(source,review);
const observed=surveyedHouse(source,{...review,
 sightings:[...new Set([...review.sightings,...elevenPublicEnds.stations])],
 facadeEvidence:"Street side already surveyed. The north brick end and southern corner returns are independently confirmed; hidden walls remain provisional.",
 buildObservedWall:w=>drawElevenPublicEnds(w)??frontage(w),
});
export const houseEleven={
 card:{...observed.card,build:(v:Parameters<typeof original.card.build>[0])=>(v.heightMode==="archive"?original:observed).card.build(v)},
 place(s:Parameters<typeof original.place>[0],mode:"panorama"|"archive"="panorama"){
  return (mode==="archive"?original:observed).place(s,mode);
 },
};
export const houseElevenSourceId=source.group;
