import {type XZ} from "../../../../../construction/observed-model";
import type {IndustrialSource} from "../../15-21491-9901/vodoprovodnaya-industrial/industrial-shell";
type Box=readonly [number,number,number,number];
type P=readonly number[];
export function sceneFrame(src:IndustrialSource){
 const points=src.parts.flatMap(p=>p.fragments.flatMap(f=>f.polygons.flatMap(g=>g.ring)));
 const E=points.map(p=>p[0]!),N=points.map(p=>p[1]!);
 const ext:Box=[Math.min(...E),Math.min(...N),Math.max(...E),Math.max(...N)];
 const origin:XZ=[(ext[0]+ext[2])/2,(ext[1]+ext[3])/2];
 const ownerCell="x"+Math.floor(origin[0]/96)+"-z"+Math.floor(origin[1]/96);
 const cellBounds:Readonly<Record<string,Box>>=Object.freeze({
  [ownerCell]:[ext[0]-.0002,ext[1]-.0002,ext[2]+.0002,ext[3]+.0002],
 });
 return {ext,origin,ownerCell,cellBounds,a:(p:P):XZ=>[p[0]!,p[1]!]};
}
/** A physical source run may be read in reverse along a clipped fragment.
 * Infer the normal rate from membership of the identical footprint, not order. */
export function outside(a:XZ,b:XZ,rings:readonly (readonly P[])[]):XZ{
 const l=Math.hypot(b[0]-a[0],b[1]-a[1]),n:XZ=[-(b[1]-a[1])/l,(b[0]-a[0])/l];
 const m:XZ=[(a[0]+b[0])*.5+.03*n[0],(a[1]+b[1])*.5+.03*n[1]];
 const inside=(r:readonly P[])=>{
  let here=false;
  for(const [i,p] of r.entries()){
   const q=r[(i+1)%r.length]!;
   if((p[1]!>m[1])!==(q[1]!>m[1])&&m[0]<(q[0]!-p[0]!)*(m[1]-p[1]!)/(q[1]!-p[1]!)+p[0]!)here=!here;
  }
  return here;
 };
 return rings.some(inside)?[-n[0],-n[1]]:n;
}