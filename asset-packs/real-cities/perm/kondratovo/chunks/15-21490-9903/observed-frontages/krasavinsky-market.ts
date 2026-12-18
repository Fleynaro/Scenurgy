import source from "./krasavinsky-market.source.json";
import {observedFrontage,sign,windows,type VerifiedSource} from "../../../construction/observed-frontage";

const main="105877242",glassEnd="6987489530";
/** Storefront inventory is separate from the original source outline and height.
 * The glazed corner adds no invented interior or copies of parked cars. */
export const krasavinskyMarket=observedFrontage(source as unknown as VerifiedSource,{
 heading:"Кондратово • Красавинский 5/2–5/3",category:"Магазины",
 description:"Торговый центр с центральным входом, синим цоколем, красной лентой вывесок и остеклённым торцом. Плана и местоположения исходных частей не меняет.",
 witnesses:["1408420421_649010400_23_1759224137","1408423534_649010590_23_1759224133","1408420385_649009479_23_1691910880","1408420421_649008480_23_1691910877","1408420456_649007851_23_1691910876"],
 mainInk:"chalk",base:"darkBlue",roof:"fadedZincRoof",
 // Both opposing public street views show this curtain façade reaching the adjoining eave.
 // The mapped extrusion for this projection remains 3 m in Archive mode.
 renderHeight:(part,h,mode)=>part===glassEnd&&mode==="panorama"?5.55:h,
 draw(w,mode){
  const l=w.length,i=w.edge;
  w.wall("plinthBlue","paintedPlinth","darkBlue",0,l,.31,.69,.027);
  if(w.part===glassEnd&&i<4){
   const upper=mode==="archive"?2.78:5.39;
   windows(w,"glassPavilion",.12,l-.12,.72,upper,Math.max(2,Math.round(l/1.1)),"glass2","darkBlue");
   if(w.lod!=="far")for(const [k,y] of [2.02,3.38,4.48].entries())if(y<upper-.10)w.wall("curtainCourse"+k,"windowMullion","frame",.12,l-.12,y,y+.047,.085);
   return;
  }
  if(w.part!==main||l<5)return;
  if(i===7){
   w.wall("storeRibbon","signRibbon","red",.05,l-.05,2.66,3.31,.067);
   w.wall("eave","slimEave","zinc",0,l,5.64,5.90,.059);
   const u=l*.50;
   windows(w,"mainGlazing",u-2.5,u+2.5,3.33,5.58,5,"glass2","darkBlue");
   windows(w,"entry",u-2.2,u+2.2,.17,2.53,4,"glass2","darkBlue");
   w.solid("entryCanopy","publicCanopy","darkBlue",u,2.6,5.6,.16,.74);
   for(const [j,t] of [.13,.29,.67,.83].entries())windows(w,"shopFront"+j,l*t-2.09,l*t+2.09,.88,2.38,3,"glass","frame");
   for(let j=0;j<12;j++){const x=(j+.53)*l/12;if(Math.abs(x-u)>3.5)windows(w,"upperLight"+j,x-.34,x+.34,3.66,5.16,1,"glass2","frame");}
   if(mode==="panorama"){
    // The shallow central crest and two small roof volumes are visible in both street panoramas.
    w.pediment("centralCrest","chalk","fadedZincRoof",u,7.4,5.87,.72,1.68);
    for(const [j,x] of [l*.22,l*.77].entries())w.pediment("roofCap"+j,"deepBrick","terra",x,2.0,6,.59,1.1,1.45);
    sign(w,"areaTitle","КРАСАВИНСКИЙ",l*.50,5.88,l*.69,.74,"darkBlue");
   }else sign(w,"areaTitle","КРАСАВИНСКИЙ",l*.50,5.35,l*.60,.52,"darkBlue");
   sign(w,"shopTitle","МАГНИТ",l*.26,2.77,l*.21,.36,"white");
   sign(w,"shopCosmetics","КОСМЕТИК",l*.72,2.77,l*.26,.34,"white");
  } else if(i===6||i===8||i===9||i===10||i===11){
   w.wall("cornerRed","signRibbon","red",0,l,2.66,3.18,.047);
   if(l>7)for(const [j,t] of [.30,.70].entries())windows(w,"retailReturn"+j,l*t-1.26,l*t+1.26,.83,2.40,2,"glass","frame");
  } else if(i===0||i===3||i===13){
   for(const [j,t] of [.25,.63].entries())windows(w,"secondaryWindow"+j,l*t-.55,l*t+.55,3.45,4.82,1,"glass2","frame");
  }
 }
});
