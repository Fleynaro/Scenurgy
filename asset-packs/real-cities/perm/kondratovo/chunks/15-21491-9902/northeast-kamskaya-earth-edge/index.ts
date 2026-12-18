import {drawUndergrowth} from "./undergrowth";
import type {Survey, XZ, XYZ} from "../../../../../construction/observed-model";
import {measuredFoliage, type CrownKnot} from "../../../../../construction/foliage-envelope";
import {branchArchiveAxis} from "../northeast-kamskaya-branch-walk/evidence";

/** Archive frame in metres. Only the last NW shoulder before the old district
 * cut is reconstructed here. Widths and crown heights are visual estimates,
 * not surveyed tree locations; the vegetation source polygon stays unchanged. */
export const earthEdgeEvidence={sheet:"15/21491/9902",axis:"7678982",green:"4708294",cell:"x3-z2",cutNorth:244.05,
 stations:["1408443369_648974378_23_1758789088","1408445695_648971941_23_1758789085","1408447735_648969718_23_1758789082"]} as const;
const a=branchArchiveAxis.at(-2)!, b=branchArchiveAxis.at(-1)!;
const len=Math.hypot(b[0]-a[0],b[1]-a[1]),dx=(b[0]-a[0])/len,dz=(b[1]-a[1])/len;
function en(s:number,left:number):XZ{return [a[0]+s*dx-left*dz,a[1]+s*dz+left*dx];}
const profiles=[
 // chainage, irregular earth width beyond road, darker wetted fraction
 [6.9,.05,.22],[8.2,.96,.29],[10.9,1.53,.39],[13.2,2.24,.47],[16.4,2.76,.47],[19.1,2.54,.41],
 [21.9,2.29,.29],[25.5,2.13,.37],[28.1,1.67,.43],[31.7,1.62,.35],[34.6,1.89,.38],
 [37.4,1.63,.32],[40.2,1.25,.25],[43.0,.90,.30],[44.5,.76,.35],
] as const;
function strip(sv:Survey,i:number,low:number,high:number,low2:number,high2:number,layer:0|1|2){
 const up:XYZ=[0,1,0];
 // Clip the whole cross-section against the old archive cut, never extend the texture
 // north by rounding off a sample centre. Do not pave the ground or build a curb.
 function point(at:number,offset:number):XYZ {
  const dist=3.25+offset, ce=(earthEdgeEvidence.cutNorth-a[1]-dx*dist)/dz, p=en(Math.min(at,ce),dist);
  return [p[0],.033+Math.min(offset/3,1)*.008,p[1]];
 }
 const j=profiles[i]![0],k=profiles[i+1]![0],q=[point(j,low),point(j,high),point(k,high2),point(k,low2)];
 for(const [m,n] of [[1,2],[2,3]] as const){
  const u=q[0]!,v=q[m]!,w=q[n]!;
  if(Math.abs((v[0]-u[0])*(w[2]-u[2])-(v[2]-u[2])*(w[0]-u[0]))<1e-5)continue;
  sv.tri("kondratovo.ne.earthEdge."+(["moist","soil","fringe"][layer]),"unpavedRoadside",layer===0?"soil":layer===1?"vergeDirtTread":"roadsideTurf",u,v,w,up);
 }
}
const crowns:readonly CrownKnot[]=[
 [15.8,10.6,1.56,3.8,.14],[19.2,10.75,2.46,5.3,.09],[23.6,10.9,2.7,5.9,.16],
 [27.2,10.85,2.6,4.9,.12],[30.3,10.55,2.23,5.2,.15],[32.6,10.15,1.38,4.2,.20],
].map(([s,d,r,h,l])=>{const [e,n]=en(s!,d!);return [e,n,r!,h!,l!] as CrownKnot;});
export function drawNortheastKamskayaEarthEdge(sv:Survey,cell?:string):void {
 if(cell!==undefined&&cell!==earthEdgeEvidence.cell)return;
 for(let i=0;i<profiles.length-1;i++){
   const p=profiles[i]!,q=profiles[i+1]!,v=p[1]*p[2],w=q[1]*q[2];
   strip(sv,i,0,v,0,w,0);strip(sv,i,v,p[1],w,q[1],1);
   // Feather meadow into the surveyed damp band. No second green polygon
   // over the archived face: this only fills the narrow gap on its road side.
   const fringe=(t:typeof p)=>t[1]+Math.min(3.83-t[1],Math.max(0,Math.sin((t[0]-7.0)/37*Math.PI))*(2.5+.32*Math.sin(t[0]*2.2)));
   strip(sv,i,p[1],fringe(p),q[1],fringe(q),2);
 }
 drawUndergrowth(sv,en);
 measuredFoliage(sv,"kondratovo.ne.earthEdge.thicket",crowns,"cool");
}
