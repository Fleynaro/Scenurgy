import type {Survey,Ink,XZ,XYZ} from "../../../../../construction/observed-model";
import {crown} from "../../../../../construction/street-plants";

const prefix="kondratovo.mulyanka.north-field-edge.";
const cell="x10-z17";
const topGround=.041;
const up:XYZ=[0,1,0];
const gt=(q:XZ,y:number):XYZ=>[q[0],y,Math.min(q[1],1660.48)];
const point=(p:XZ,q:XZ,t:number):XZ=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t];
const edge=(a:XZ,b:XZ):XZ=>{
 const dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz);return [dz/l,-dx/l];
};
export const mulyankaNorthVergeEvidence={
 tile:"15/21492/9900",road:"7678982",walk:"5382617",capture:"2025-09-25",
 stations:[
  "1408514069_648831372_23_1758788366","1408515232_648828979_23_1758788358","1408516085_648826070_23_1758788353",
 ],
 // Signed carriageway vertices through the old north-side cut. The final
 // point is interpolated at the exported project's boundary, not a cut in
 // the actual lanes. No divested new connection beyond this edge.
 track:[
   [1040.57953182,1640.30182155],[1043.75111143,1645.06187981],
   [1045.33619297,1650.13880121],[1046.94825412,1660.34000],
 ] as readonly XZ[],
 gateRun:1,
 fascia:[
  {owner:"1579955703",ink:"brownSlateRoof",certainty:"visible above fence only"},
  {owner:"1579955783",ink:"weatheredAnthraciteRoof",certainty:"muted visible roof; geometry kept"},
 ] as const,
};
// Roof pigments are conservative readings, not a source elevation change.
export function roofInkAtNorthVerge(id:string):Ink|undefined{
 return mulyankaNorthVergeEvidence.fascia.find(p=>p.owner===id)?.ink;
}

const segments=mulyankaNorthVergeEvidence.track;
// Exact surveyed road ribbon fragments, clipped against the already
// rendered archive footway. No gravel covers path 5382617 near the junction.
const shoulderTessellation:readonly (readonly XZ[])[]=[[[1040.68118,1646.54634],[1041.96857,1645.92383],[1038.9734,1641.37197]],[[1038.9734,1641.37197],[1037.70846,1642.21479],[1040.68118,1646.54634]],[[1045.53365,1644.19993],[1043.4506,1638.38885],[1042.18567,1639.23167]],[[1043.4506,1638.38885],[1045.53365,1644.19993],[1046.82104,1643.57742]],[[1041.99849,1650.83726],[1043.15705,1650.59482],[1043.51534,1650.33903]],[[1043.51534,1650.33903],[1041.96857,1645.92383],[1040.64517,1646.56375]],[[1040.64517,1646.56375],[1041.99849,1650.83726],[1043.51534,1650.33903]],[[1048.6739,1649.44034],[1046.85705,1643.56001],[1045.53365,1644.19993]],[[1045.53365,1644.19993],[1047.09803,1649.77011],[1048.6739,1649.44034]],[[1041.95934,1650.84545],[1042.07517,1651.56207],[1042.50269,1651.06357]],[[1042.5107,1651.05624],[1043.15705,1650.59482],[1041.95934,1650.84545]],[[1041.95934,1650.84545],[1042.50269,1651.06357],[1042.50648,1651.05966]],[[1042.50648,1651.05966],[1042.5107,1651.05624],[1041.95934,1650.84545]],[[1042.44914,1653.87566],[1045.05835,1660.48],[1043.84188,1652.30524]],[[1043.84188,1652.30524],[1043.72337,1652.38985],[1042.44914,1653.87566]],[[1045.05835,1660.48],[1042.44914,1653.87566],[1043.51665,1660.48]],[[1050.31646,1659.80773],[1048.71305,1649.43215],[1047.09803,1649.77011]],[[1047.09803,1649.77011],[1048.81509,1660.04499],[1050.31646,1659.80773]]];
const fenceSide=[4.55,4.59,4.30,4.71] as const;
function shoulderAt(i:number,w:number):XZ{
 const a=segments[i]!,b=segments[Math.max(0,i-1)]!,c=segments[Math.min(segments.length-1,i+1)]!;
 const [u,v]=edge(b,c);return [a[0]+w*u,a[1]+w*v];
}
export const mulyankaNorthVergeBounds={[cell]:[1034.1,1637.42,1052.60,1660.48] as const};
const foliage=[
 {x:1038.15,z:1646.13,w:1.04,h:.69},{x:1039.46,z:1649.82,w:1.07,h:.88},
 {x:1038.72,z:1652.78,w:1.49,h:1.51},{x:1039.65,z:1655.30,w:1.73,h:2.00},
 {x:1041.80,z:1657.16,w:1.50,h:1.37},{x:1040.45,z:1658.49,w:2.0,h:1.84},
] as const;
function drawFenceFace(d:Survey,key:string,a:XZ,b:XZ,h:number,gate=false){
 const l=Math.hypot(b[0]-a[0],b[1]-a[1]),m=point(a,b,.5),N=edge(a,b),T:XZ=[-N[1],N[0]];
 const near=d.lod==="near"&&d.baseFacadeLod==="near";
 const stock:Ink="agedBrownRibbedMetal";
 const P=(u:number,y:number,v=0):XYZ=>[m[0]+T[0]*u+N[0]*v,y+topGround,m[1]+T[1]*u+N[1]*v];
 d.box(key+".sheet","ruralFencePanel",stock,P(0,h/2),T,N,l,h,.053);
 if(d.lod==="far")return;
 // Vertical ribs model the publicly visible corrugation, not individual
 // bolt heads everywhere. Full city keeps the same sheet/gate silhouette.
 if(near){
  const count=Math.ceil(l/.16);
  for(let i=1;i<count;i++){
   const off=l*(i/count-.5);
   d.box(key+".rib."+i,"fenceCorrugation",stock,P(off,h/2,.037),T,N,.019,h-.04,.039);
  }
 }
 for(const side of [-1,1])d.box(key+".post."+side,"fencePost","weatheredAnthraciteRoof",P(side*(l/2-.038),h*.51),T,N,.077,h*1.03,.095);
 if(gate){
  d.box(key+".split","gateSeam","seamConcrete",P(0,h*.50,.032),T,N,.031,h-.057,.023);
  if(near)d.rod(key+".latch","gateLatch","zinc",P(-.12,h*.52,.056),P(.092,h*.52,.056),.013,.013,5);
 }
}

/** Retain the graph and old road positions. Gravel defines the true observed
 * pavement edge visually, without editing the signed navigation centreline.
 * A public-facing metal boundary is not a claim about a cadastral boundary.
 */
export function drawMulyankaNorthPublicEdge(d:Survey,id?:string):number{
 if(id!==undefined&&id!==cell)return 0;
 const had=d.lod!=="far";
 for(const [i,t] of shoulderTessellation.entries())d.tri(prefix+"shoulder."+i,"fieldRoadShoulder","vergeDirtTread",
   gt(t[0]!,topGround),gt(t[1]!,topGround),gt(t[2]!,topGround),up);
 for(let i=0;i<segments.length-1;i++){
  const j=i+1;
  for(const sgn of [-1,1]){
   const ang=(side:number,at:number)=>shoulderAt(at,side*sgn);
   // Coarse grassy strip is beyond the usable road, on the photo-facing
   // slope; the nearby archived walk on the opposite side stays above it.
   const advance=sgn===1?4.25:3.98;
   d.quad(prefix+"grass."+i+"."+sgn,"unsealedRoadVerge","roadsideTurf",gt(ang(3.42,i),.026),gt(ang(3.42,j),.026),
     gt(ang(advance,j),.020),gt(ang(advance,i),.020),up);
  }
  const a=shoulderAt(i,fenceSide[i]!),b=shoulderAt(j,fenceSide[j]!);
  if(i===mulyankaNorthVergeEvidence.gateRun){
   const u=point(a,b,.16),v=point(a,b,.86);
   drawFenceFace(d,prefix+"fence."+i+".head",a,u,1.90);
   drawFenceFace(d,prefix+"fence."+i+".gate",u,v,1.96,true);
   drawFenceFace(d,prefix+"fence."+i+".tail",v,b,1.91);
   // The witness shows a gravel apron stopping at the closed gate.
   const p=point(shoulderAt(i,2.88),shoulderAt(j,2.88),.12),q=point(shoulderAt(i,2.82),shoulderAt(j,2.82),.91);
   d.quad(prefix+"gate.apron","shortGravelApron","vergeDirtTread",gt(p,.044),gt(q,.044),gt(v,.037),gt(u,.037),up);
  }else drawFenceFace(d,prefix+"fence."+i,a,b,i===2?2.12:1.95);
 }
 for(const [i,p] of foliage.entries()){
  const full=d.lod==="near"&&d.baseFacadeLod==="near",ink:Ink=i===2||i===5?"vergeAutumnLeaf":i===4?"leaf":"leaf3";
  const sy=p.h*.64;
  if(had)d.rod(prefix+"hedge."+i+".stem","vergeStem","bark",[p.x,0,p.z],[p.x+.12,sy,p.z-.08],.064,.027,6);
  crown(d,prefix+"hedge."+i+".crown",ink,[p.x,sy,p.z],p.w,p.h*.58,p.w*.78,i+3,true);
  if(full)crown(d,prefix+"hedge."+i+".shoulder","leaf2",[p.x-.42,sy*.78,p.z+.22],p.w*.62,p.h*.44,p.w*.57,i+11,true);
 }
 return segments.length-1;
}
