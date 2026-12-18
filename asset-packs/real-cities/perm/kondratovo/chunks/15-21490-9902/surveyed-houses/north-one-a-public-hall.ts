import source from "./north-one-a-public-hall.json";
import type {ReviewedWall} from "../../../construction/surveyed-house";
import {ordinaryExterior,drip} from "../../../construction/ordinary-exterior";
import {bank,field} from "../../../construction/registered-openings";

const MAIN="105857501",WING="4165207229";
function facade(w:ReviewedWall):number|undefined{
 const L=w.length,e=w.edgeIndex;
 drip(w,"longMetalRainEdge","fadedZincRoof",.16);
 if(w.partId===WING){
   field(w,"neutralLowerWing","pale",0,L,w.plinth,w.h-.05);
   return 0;
 }
 if(w.partId!==MAIN||e!==5&&e!==6&&e!==4)return;
 field(w,"wideCreamBrickFace","pale",0,L,w.plinth,w.h-.12);
 field(w,"buffCourseBelowUpperStorey","warmBand",0,L,3.39,3.61,.043);
 field(w,"plasteredLintelBelt","chalk",0,L,w.h-.56,w.h-.16,.057);
 let n=0;
 if(e===5){
   // The plaza-facing elevation is a single measured 68 m wall. Opaque
   // fields remain between real narrow glazing; only this facade has the
   // evidenced long pair of external window rows.
   const top=[
     2.3,5.67,9.13,12.99,16.06,19.25,22.73,25.90,29.18,32.77,
     36.41,39.72,43.16,46.56,50.12,53.59,56.97,60.17,63.56,66.92,
   ];
   for(const [i,u] of top.entries())
     n+=bank(w,{id:"longUpperSash."+i,centre:u,width:i%7===4?1.52:1.82,
       centreY:4.72,height:1.28,panes:i%4===3?3:2,surround:i%6===4?"stone":"frame"});
   for(const [i,u] of [3.2,6.98,11.15,15.42,21.68,25.34,29.14,37.89,41.82,50.89,54.58,62.97].entries())
     n+=bank(w,{id:"separateGroundGlass."+i,centre:u,width:i%4===2?1.85:1.49,
       centreY:1.96,height:1.33,panes:2,glass:["smokeGlass","glass3","curtain"]});
   return n;
 }
 for(const [i,t] of [.22,.51,.80].entries())
   n+=bank(w,{id:"observedShortSideUpper."+i,centre:L*t,width:1.81,
     centreY:4.69,height:1.23,panes:2});
 return n;
}
export const northPublicHallOneA=ordinaryExterior(source,"светлый общественный корпус 1А",{
 description:"Длинный двухэтажный фасад с отдельными верхними окнами и нерегулярными нижними проёмами. Крыло и исходные высоты 6/4 м не заменялись. Внутренняя и скрытая сторона не проверены.",
 unobserved:{family:"plain",wall:"pale",detail:"warmBand",bayM:4.52},fronts:{},
 floors:p=>p.id===MAIN?2:1,streetPlinth:"stone",
 sightings:["1408429708_648990413_23_1691911034","1408422049_648997756_23_1759224008","1408425181_648998026_23_1759224017"],
 flatRoofPigments:{[MAIN]:"fadedZincRoof",[WING]:"roof"},limitedFrontage:true,buildObservedWall:facade,
});
