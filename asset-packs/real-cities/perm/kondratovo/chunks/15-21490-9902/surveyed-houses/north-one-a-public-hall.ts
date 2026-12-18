import source from "./north-one-a-public-hall.json";
import type {ReviewedWall} from "../../../construction/surveyed-house";
import {ordinaryExterior,drip} from "../../../construction/ordinary-exterior";
import {bank,field} from "../../../construction/registered-openings";
import {Survey} from "../../../../../construction/observed-model";
import {drawNorthPublicHallHip,hallEave,hallRidge} from "./north-one-a-hip";

const MAIN="105857501",WING="4165207229";
const proof=["1408429631_648988156_23_1691911040","1408429703_648985405_23_1691911048","1408429637_648989896_23_1691911036"];
function facade(w:ReviewedWall):number|undefined{
 const L=w.length,e=w.edgeIndex,scale=w.h/6;
 if(w.partId===WING){
   drip(w,"lowOpaqueWingEdge","roof",.12);
   field(w,"neutralLowerWing","pale",0,L,w.plinth,w.h-.05);
   return 0;
 }
 if(w.partId!==MAIN)return;
 if(e===5){
   // Continuous weather-dark fascia recessed below the zinc plane, seen on
   // the whole long face. It does not claim that the western roof was seen.
   w.box("darkWideEave","weatheredRoofEdge","shopCharcoal",L/2,w.h-.157,L,.283,.38);
   field(w,"underEaveLimeStrip","chalk",0,L,w.h-.46,w.h-.32,.035);
 }else drip(w,"longMetalRainEdge","fadedZincRoof",.14);
 if(e!==5&&e!==6&&e!==4)return e===3?0:undefined;
 field(w,"wideCreamBrickFace","pale",0,L,w.plinth,w.h-.40);
 field(w,"buffCourseBelowUpperStorey","warmBand",0,L,3.39*scale,3.53*scale,.033);
 let n=0;
 if(e===5){
   // The public eastern elevation is a 68.7 m field. Preserve opaque
   // masonry between the upper sashes and the less regular ground row.
   const top=[2.3,5.67,9.13,12.99,16.06,19.25,22.73,25.90,29.18,32.77,
    36.41,39.72,43.16,46.56,50.12,53.59,56.97,60.17,63.56,66.92];
   for(const [i,u] of top.entries()){
     n+=bank(w,{id:"longUpperSash."+i,centre:u,width:i%7===4?1.64:1.88,
        centreY:4.65*scale,height:1.60,panes:i%4===3?3:2,surround:"frame",glass:["curtain","smokeGlass","glass3"]});
     if(w.lod==="near"||w.lod==="mid"&&i%2===0)w.rect("upperSill."+i,"windowSill","sill",u-.99,u+.99,4.65*scale-.89,4.65*scale-.82,.10);
   }
   for(const [i,u] of [3.2,6.98,11.15,15.42,21.68,25.34,29.14,37.89,41.82,50.89,54.58,62.97].entries())
     n+=bank(w,{id:"separateGroundGlass."+i,centre:u,width:i%4===2?1.81:1.44,
       centreY:1.96*scale,height:1.48,panes:2,glass:["smokeGlass","glass3","curtain"]});
   return n; // No doorway, courtyard plan, signage or building-use inference.
 }
 for(const [i,t] of [.22,.51,.80].entries())
   n+=bank(w,{id:"observedShortSideUpper."+i,centre:L*t,width:1.81,
     centreY:4.69*scale,height:1.60,panes:2});
 return n;
}
const common=ordinaryExterior(source,"светлый общественный корпус 1А",{
 description:"Общественный корпус 1А: длинная светлая кирпичная стена с двумя рядами окон, выраженным карнизом и скатом цинковой крыши. Вторая архивная часть и план не менялись. Западная крыша скрыта.",
 unobserved:{family:"plain",wall:"pale",detail:"warmBand",bayM:4.52},fronts:{},
 floors:p=>p.id===MAIN?2:1,streetPlinth:"stone",
 sightings:proof,
 flatRoofPigments:{[MAIN]:"fadedZincRoof",[WING]:"roof"},limitedFrontage:true,buildObservedWall:facade,
 facadeEvidence:"public east wall and northern hip; screened west roof not inferred; no new access locations",
 calibratedFlat:{[MAIN]:{evidence:"multi-panorama-silhouette",sourceHeightM:6,visualHeightM:hallEave,workingRangeM:[7.1,8.2],
   compared:[{station:proof[0]!,roofM:7.84},{station:proof[1]!,roofM:7.71},{station:proof[2]!,roofM:7.21}]}},
});
export const northPublicHallOneA:typeof common={
 card:{...common.card,build(v){
  const m=common.card.build(v);
  if(v.heightMode==="archive")return m;
  const d=new Survey(v.lod==="far"?"far":v.lod==="mid"?"mid":"near");drawNorthPublicHallHip(d,true);
  return {...m,meshes:[...m.meshes,...d.model().meshes],facts:{...m.facts,renderedRoofMaxM:hallRidge,eaveEstimateM:hallEave}};
 }},
 place(d,mode="panorama"){
  const set=common.place(d,mode);
  if(mode==="archive")return set;
  drawNorthPublicHallHip(d,false);
  return {...set,renderedRoofMaxM:hallRidge};
 },
};
