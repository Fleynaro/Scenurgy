import type {Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import {wallFrame,type SourceShell} from "../kamskaya-south-frontages/facade-frame";
import {drawNorthPairRoof,kamskayaNorthPairEvidence} from "./source";

const c=kamskayaNorthPairEvidence.groups["105881015"];

export function drawKamskayaTenA(d:Survey,g:SourceShell,o:XZ):boolean{
 if(g.walls.length!==4||!g.tops.length||g.walls.some(([lo,hi])=>lo!==0||hi!==6)||g.plans.length)return false;
 const k="kondratovo.kamskaya.b105881015";
 const door=c.entrances[0]!;
 for(const [i,s] of g.walls.entries()){
  const w=wallFrame(d,k+".wall"+i,s,o),{face,inset,len}=w;
  face("foundation","observedKamskayaStonePlinth","panelConcrete",0,len,0,.37);
  face("wall","observedKamskayaTanMasonry","warmBand",0,len,.37,c.eave-.13);
  face("eave","observedKamskayaTimberCornice","roof",0,len,c.eave-.13,c.eave);
  if(i!==door.wall)continue;
  const x=len*door.fraction;
  face("between-storey-roll","observedKamskayaBrickRelief","umber",0,len,2.38,2.435,.012);
  face("entry-reveal","mappedKamskayaResidentialEntry","black",x-.61,x+.61,0,1.98,.016);
  face("entry-door","mappedKamskayaResidentialEntryPanel","shopWalnut",x-.52,x+.52,.045,1.91,.023);
  if(d.lod!=="far"){
   for(const [j,t,r] of [[0,.23,1.63],[1,.50,.96],[2,.75,1.63]] as const){
    const c=t*len;inset("upper"+j,"smokeGlass",c,r,2.91,4.12,"frame",r>1.3?3:2);
    face("pale-lintel","observedKamskayaLintel","sill",c-r*.54,c+r*.54,4.13,4.204,.024);
    if(j!==1)inset("ground"+j,"smokeGlass",c,r,1.07,2.11,"frame",3);
   }
  }
  // The mapped source point projects directly under the two-view gabled entry hood.
  const {at,u,n}=w;
  const inside=-.018,near=.67,heel=2.06,apex=2.43,a=x-.84,b=x+.84;
  const lift=(f:number,y:number,v:number):XYZ=>at(f,y,v);
  const up:XYZ=[0,1,0],out:XYZ=[n[0],0,n[1]];
  for(const [j,left,right] of [[0,a,x],[1,x,b]] as const){
   const h=(f:number)=>f===x?apex:heel;
   const A=lift(left,h(left),inside),B=lift(right,h(right),inside),C=lift(right,h(right),near),D=lift(left,h(left),near);
   d.quad(k+".canopy"+j,"observedKamskayaGabledCanopy","weatheredAnthraciteRoof",A,B,C,D,up);
   d.quad(k+".canopy-soffit"+j,"observedKamskayaCanopySoffit","shopWalnut",lift(left,h(left)-.09,inside),lift(right,h(right)-.09,inside),lift(right,h(right)-.09,near),lift(left,h(left)-.09,near),[0,-1,0]);
   d.quad(k+".canopy-nose"+j,"observedKamskayaCanopyEdge","door",D,C,lift(right,h(right)-.09,near),lift(left,h(left)-.09,near),out);
   const v=j===0?left:right;
   d.quad(k+".canopy-return"+j,"observedKamskayaCanopyEdge","door",lift(v,heel,inside),lift(v,heel,near),lift(v,heel-.09,near),lift(v,heel-.09,inside),[u[0]*(j===0?-1:1),0,u[1]*(j===0?-1:1)]);
  }
 }
 drawNorthPairRoof(d,k,c,o,"brownSlateRoof");
 return true;
}
