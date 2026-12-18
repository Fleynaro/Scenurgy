import source from "./north-nineteen-garages.json";
import type {ReviewedWall} from "../../../construction/surveyed-house";
import {ordinaryExterior,drip} from "../../../construction/ordinary-exterior";
import {field} from "../../../construction/registered-openings";
import type {Ink} from "../../../../../construction/observed-model";

const MAIN="1580613034";
const panels:readonly Ink[]=["russet","baseGray","deepBrick","storeOrange","rust","pavement"];
function facade(w:ReviewedWall):number|undefined{
 const L=w.length;
 if(w.partId!==MAIN){drip(w,"shortCarportCornice","pavement");return 0;}
 drip(w,"concreteRoofCoping","pavement",.142);
 if(w.edgeIndex!==6&&w.edgeIndex!==8)return 0;
 const cuts=w.edgeIndex===6?
   [0,3.84,8.66,13.05,17.81,21.66,25.05]:
   [0,4.73,9.92,15.05,20.74,25.46,31.08,35.62];
 for(let i=1;i<cuts.length;i++){
   const a=cuts[i-1]!,v=cuts[i]!;
   field(w,"segmentedMasonry."+i,i%3===1?"russet":i%3===2?"pale":"stone",a,v,w.plinth,w.h-.18,.020);
   // Closed facade panels only, by visible row and colour. They are not
   // interactive doors, mapped approaches, or hardware/access state.
   const u0=a+.32,u1=Math.min(v-.24,L-.05),ink=panels[(i+2*(w.edgeIndex%3))%panels.length]!;
   if(u1<=u0)continue;
   if(w.lod==="far")w.rect("closedGarageFacing."+i,"opaqueFacadePanel",ink,u0,u1,.12,2.39,.058);
   else w.box("closedGarageFacing."+i,"opaqueFacadePanel",ink,(u0+u1)/2,1.255,u1-u0,2.27,.077);
   if(w.lod!=="far")for(const [j,y] of [1.02,1.76,2.18].entries())
     w.rect("weatheredPanelJoint."+i+"."+j,"facadePanelJoint","seamConcrete",a+.40,Math.min(v-.29,L-.06),y,y+.025,.080);
 }
 return 0;
}
export const northNineteenGarages=ordinaryExterior(source,"ряд гаражей №19",{
 description:"Три отдельных контура одного архивного ряда. Матовые красные, охристые и серые плоскости различной ширины, кирпичные простенки и выцветший край крыши. Только наружная архитектура.",
 unobserved:{family:"plain",wall:"pale",detail:"russet",bayM:5.8},fronts:{},floors:()=>1,streetPlinth:"stone",
 sightings:["1408415231_648991311_23_1691910459","1408415118_648987426_23_1691910748","1408414056_648989290_23_1691910514"],
 flatRoofPigments:{[MAIN]:"roof","3695014044":"pavement","3695014214":"roof"},
 limitedFrontage:true,buildObservedWall:facade,
});
