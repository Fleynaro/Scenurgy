import type {Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import type {WestKamskayaShape} from "./index";
export const redId="6457162982";
/** The archived 6 m envelope is not the observed parapet. At stations 2608
 * and 2612 the projected top is well above the roof; intersecting image rays
 * at the signed facade depth gives roughly 2.8–3.3 m. Keep original XY, the
 * isolated standing vent, the visible strip window; do not infer a garage use. */
export function drawFlatBrick(s:Survey,g:WestKamskayaShape,o:XZ){
 if(g.walls.length!==4||g.tops.length!==2||g.plans.length||g.walls[0]?.[2]!==-264.437||g.tops.some(t=>t[0]!==6))return false;
 const k="kondratovo.west-kamskaya.observed.b"+redId,roofY=3.08;
 const pt=(x:number,y:number,z:number):XYZ=>[x-o[0],y,z-o[1]];
 for(const [i,[,,x,z,X,Z]] of (g.walls as [number,number,number,number,number,number][]).entries()){
  const normal:XYZ=[Z-z,0,x-X];
  s.quad(k+".wall"+i,"observedBrickWall","russet",pt(x,.01,z),pt(X,.01,Z),pt(X,roofY,Z),pt(x,roofY,z),normal);
  s.quad(k+".coping"+i,"observedParapetCap","agedBrownRibbedMetal",pt(x,roofY,z),pt(X,roofY,Z),pt(X,roofY+.055,Z),pt(x,roofY+.055,z),normal);
 }
 for(const [,x,z,X,Z,U,V] of g.tops as [number,number,number,number,number,number,number][])
  s.tri(k+".roof","observedFlatRoof","weatheredAnthraciteRoof",pt(x,roofY+.041,z),pt(X,roofY+.041,Z),pt(U,roofY+.041,V),[0,1,0]);
 if(s.lod!=="far"){
  const [,,x,z,X,Z]=g.walls[3] as [number,number,number,number,number,number],len=Math.hypot(X-x,Z-z),u:XZ=[(X-x)/len,(Z-z)/len],n:XZ=[u[1],-u[0]],v=(t:number,y:number,d:number)=>pt(x+u[0]*t+n[0]*d,y,z+u[1]*t+n[1]*d);
  const mid=len*.48,width=2.05;
  s.box(k+".trim","observedStripWindowFrame","shutterBuff",v(mid,1.58,.018),u,n,width+.12,.83,.038);
  s.box(k+".window","observedStripWindow","glass2",v(mid,1.58,.049),u,n,width,.71,.023);
  for(let i=1;i<6;i++)s.box(k+".bar"+i,"observedWindowMullion","shutterJoint",v(mid+width*(i/6-.5),1.58,.063),u,n,.047,.71,.025);
 }
 const vent=pt(-264.73,roofY+.04,1128.20),top=pt(-264.73,4.24,1128.20);
 s.rod(k+".vent","observedRoofVent","weatheredAnthraciteRoof",vent,top,.078,.073,s.lod==="near"?8:5);
 return true;
}
