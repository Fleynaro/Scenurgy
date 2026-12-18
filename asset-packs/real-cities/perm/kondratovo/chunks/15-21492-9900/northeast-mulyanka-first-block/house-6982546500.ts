import type {Survey,XYZ} from "../../../../../construction/observed-model";
import {drawSourceEnvelope,modelReceipts,ownerCell} from "./geometry";

const owner="6982546500",up:XYZ=[0,1,0];
/** The original 3m utility block remains closed. Two surrounding panoramas
 * support the light-grey metal shell and cobalt return visible next to the court.
 * Do not turn the rectangular panels into invented service doors or windows. */
export function block6982546500(d:Survey,cell?:string,detail=true):boolean{
 if(cell!==undefined&&cell!==ownerCell(owner))return false;
 if(!detail)return drawSourceEnvelope(d,owner,"pale",cell,false);
 const part=modelReceipts[owner][0]!,ring=part.rings[0]!,over=part.h;
 const k="kondratovo.mulyanka."+owner+"."+part.src.partId;
 const m=(p:readonly number[],h:number):XYZ=>[p[0]!,h,p[1]!];
 for(const a of part.roof)d.tri(k+".roof","sourceRoof","darkBlue",m(a[0]!,over),m(a[1]!,over),m(a[2]!,over),up);
 const sign=Math.sign(ring.reduce((s,p,i)=>{const q=ring[(i+1)%ring.length]!;return s+p[0]!*q[1]!-p[1]!*q[0]!;},0));
 const detailed=d.lod==="near"&&d.baseFacadeLod==="near";
 for(const [j,a] of ring.entries()){
  const b=ring[(j+1)%ring.length]!,e=b[0]!-a[0]!,n=b[1]!-a[1]!,len=Math.hypot(e,n);
  const x=e/len,z=n/len,out:XYZ=[z*sign,0,-x*sign];
  const p=(u:number,h:number,offset=.003):XYZ=>[a[0]!+x*u+out[0]*offset,h,a[1]!+z*u+out[2]*offset];
  const tag=k+".facade."+j;
  d.quad(tag,"observedUtilityPanel",j===1?"darkBlue":"baseGray",p(0,0,0),p(len,0,0),p(len,over,0),p(0,over,0),out);
  for(const [name,ink,low,high] of [["base","seamConcrete",.015,.15],["eave","darkBlue",over-.13,over]] as const)
   d.quad(tag+"."+name,"observedUtilityTrim",ink,p(0,low),p(len,low),p(len,high),p(0,high),out);
  if(detailed&&j!==1){
   const divisions=Math.max(2,Math.round(len/.73));
   for(let i=1;i<divisions;i++){
    const u=i*len/divisions;
    d.quad(tag+".joint."+i,"observedUtilityPanelJoint","sill",p(u-.013,.15),p(u+.013,.15),p(u+.013,over-.16),p(u-.013,over-.16),out);
   }
  }
 }
 return true;
}
