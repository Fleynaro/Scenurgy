import source from "./krasavinsky-market.source.json";
import {observedFrontage,sign,windows,type FacadeDesign,type VerifiedSource} from "../../../construction/observed-frontage";

import {coreEaveM,wingEaveM,crownM,marketZincRoof} from "./krasavinsky-market-roof";

const main="105877242",glassEnd="6987489530";
/** Storefront inventory is separate from the original source outline and height.
 * The glazed corner adds no invented interior or copies of parked cars. */
const archiveDesign:FacadeDesign={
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
};

const registered=source as unknown as VerifiedSource;
const fittedRoof=marketZincRoof(registered);

/** Keep the documented source layout, while reconstructing just the
 * photographed urban exterior. All five map parts are still separate. */
export const krasavinskyMarket=observedFrontage({...registered,pitched:fittedRoof},{
 ...archiveDesign,
 description:"Красавинский: длинная светлая стена, низкий серебристый скат и высокий центральный фронт с синим остеклением. Боковое стеклянное крыло и тёплые полосы магазинов остались отдельными частями.",
 renderHeight:(part,h,mode)=>mode==="archive"?h:part===glassEnd?wingEaveM:h,
 draw(w,mode){
  if(mode==="archive"){archiveDesign.draw(w,mode);return;}
  const L=w.length,i=w.edge;
  if(w.part===glassEnd){
   // The two inner edges are shared with the old wall. Never add duplicate
   // glazing through the backing or decorate obscured interior surfaces.
   if(i!==2&&i!==3)return;
   w.wall("glazedSweep","glazedWingBack","darkBlue",.02,L-.02,.28,wingEaveM-.29,.024);
   const count=i===2?8:4,m=w.lod==="far"?Math.ceil(count/2):count;
   const lo=.17,hi=L-.17,stride=(hi-lo)/m,rows=[.52,2.50,4.52,6.41,8.35];
   for(let j=0;j<rows.length-1;j++){
    const y=rows[j]!,z=rows[j+1]!;
    for(let k=0;k<m;k++){
     const a=lo+stride*k,b=a+stride;
     w.wall("glazedPavilionCell."+j+"."+k,"windowGlazing",
       (["glass2","glass3","glass","smokeGlass"] as const)[(j*3+k*5+i)%4]!,a+.040,b-.039,y+.043,z-.033,.054);
    }
    if(w.lod!=="far")w.wall("silverGlazingRail."+j,"windowMullion","zinc",lo,hi,z-.027,z+.026,.066);
   }
   if(w.lod!=="far")for(let k=0;k<=m;k++){
    const u=lo+k*stride;
    w.wall("glassWingMullion."+k,"windowMullion","baseGray",u-.019,u+.019,.47,8.38,.070);
   }
   w.solid("glassWingZincEdge","sheetRoofEdge","zinc",L*.5,wingEaveM-.045,L-.03,.091,.18);
   return;
  }
  if(w.part!==main)return;
  w.wall("plinthBlue","paintedPlinth","darkBlue",.001,L-.001,.27,.87,.026);
  if(i===7){
   const u=L*.508;
   // The exposed storefronts differ: darker coral to the west and a
   // dusty pink fascia to the east. Do not copy the panorama bitmap.
   w.wall("westRedRetailBand","storeRibbon","marketWarmFascia",.05,u-3.12,3.98,4.79,.037);
   w.wall("eastRoseRetailBand","storeRibbon","marketRoseFascia",u+3.12,L-.05,3.98,4.79,.037);
   w.wall("blueHeader","mainPortalFascia","darkBlue",u-3.18,u+3.18,3.96,4.93,.040);
   w.solid("silverEave","metalRoofEdge","zinc",L*.5,coreEaveM-.072,L-.019,.112,.206);
   w.plaque("mainEntryTrapezoid","raisedGablePlaster","chalk",[
     [u-4.01,8.56],[u+4.01,8.56],[u+2.42,crownM],[u-2.37,crownM],
   ],.014,.158);
   w.plaque("glazedUpperSurround","bluePortalCladding","darkBlue",[
     [u-3.69,4.79],[u+3.63,4.79],[u+3.63,6.64],[u+2.49,7.40],[u-2.49,7.40],[u-3.69,6.66],
   ],.022,.119);
   for(const [j,g] of [-2.64,-1.30,0,1.31,2.59].entries()){
    const x=u+g,hi=j===0||j===4?6.57:7.15;
    w.wall("upperPortalFrame."+j,"windowFrame","baseGray",x-.595,x+.590,5.04,hi,.152);
    // Lay the local frame over the new blue skin, not behind it.
    w.wall("upperPortalLight."+j,"windowGlazing",j%2===0?"glass3":"glass2",
      x-.547,x+.545,5.08,hi-.062,.164);
    if(w.lod!=="far")w.wall("upperPortalEdge."+j,"windowMullion","zinc",x-.579,x-.549,5.06,hi,.180);
   }
   windows(w,"mainEntryGlazing",u-2.21,u+2.23,.20,3.52,4,"glass2","sill");
   w.solid("shortEntryCap","publicCanopy","darkBlue",u,3.66,5.12,.16,.72);
   for(const [j,[t,span]] of ([[.086,3.96],[.226,4.56],[.353,3.91],[.662,4.25],[.832,4.02],[.943,3.29]] as const).entries()){
     const x=L*t;windows(w,"shopFront."+j,x-span/2,x+span/2,.93,3.73,j===1||j===3?4:3,"glass","frame");
   }
   for(const [j,t] of [.047,.112,.188,.243,.317,.377,.641,.712,.787,.855,.930,.974].entries()){
     const x=L*t;windows(w,"upperSash."+j,x-.401,x+.396,5.59,7.24,1,"glass2","frame");
   }
   if(w.lod!=="far"){
    w.strut("crestMetalLeft","roof",u-4.01,8.59,u-2.37,crownM-.053,.039,.180);
    w.strut("crestMetalRidge","roof",u-2.37,crownM-.053,u+2.42,crownM-.053,.039,.180);
    w.strut("crestMetalRight","roof",u+2.42,crownM-.053,u+4.01,8.59,.039,.180);
   }
   // The small reddish roof interruptions were visible in both opposing
   // views. Their bases sit inside the shallow zinc slope, not on posts.
   for(const [j,x] of [L*.223,L*.771].entries())w.pediment("raisedRoofCap."+j,"darkBrick","terra",x,2.65,8.72,1.66,1.34,1.24);
   w.solid("letterRail","steelLetterRail","darkBlue",L*.5315,8.408,L*.825,.073,.118);
   sign(w,"areaTitle","КРАСАВИНСКИЙ",L*.529,7.88,L*.779,1.18,"darkBlue",.131);
  }else if(i===6||i===8){
   // Only the two short public returns have readable shop bays.
   if(L>3)w.wall("shortRedReturn","storeRibbon","marketWarmFascia",.04,L-.038,3.99,4.72,.043);
   if(L>6.2)windows(w,"sideGlazedBank",L*.16,L*.68,.95,3.71,3,"glass3","frame");
  }
 },
});
