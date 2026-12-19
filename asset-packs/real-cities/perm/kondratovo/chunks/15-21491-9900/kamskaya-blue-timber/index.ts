import type {Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import {wallFrame,type SourceShell} from "../kamskaya-south-frontages/facade-frame";
import blue from "./house.generated.json";

export const kamskayaBlueTimberEvidence=blue;
const p=blue.groups["1580452604"];
const pair=(a:readonly number[],b:readonly number[])=>[0,6,a[0]!,a[1]!,b[0]!,b[1]!] as const;

export function drawKamskayaBlueTimber(d:Survey,id:string,g:SourceShell,o:XZ):boolean{
 if(id!=="1580452604"||g.walls.length||g.tops.length||g.plans.length!==2)return false;
 const k="kondratovo.kamskaya.b"+id;
 const pt=(q:readonly number[],h=q[2]!):XYZ=>[q[0]!-o[0],h,q[1]!-o[1]];
 const face=(name:string,qs:readonly (readonly number[])[],front:boolean)=>{
  if(qs.length<2)throw Error("Invalid Kamskaya blue house face");
  const w=wallFrame(d,k+"."+name,pair(qs[0]!,qs[qs.length-1]!),o),n=w.normal;
  const {face,inset,len}=w;
  face("plinth","observedKamskayaBlueStoneBase","baseGray",0,len,0,.39);
  for(let i=1;i<qs.length;i++){
   const a=qs[i-1]!,b=qs[i]!,aY=a[2]!,bY=b[2]!;
   if(Math.hypot(a[0]!-b[0]!,a[1]!-b[1]!)>.001){
    d.quad(k+"."+name+".siding","observedKamskayaBlueTimberSiding","kamskayaBlueTimber",pt(a,.39),pt(b,.39),pt(b),pt(a),n);
    d.quad(k+"."+name+".eave","observedKamskayaWeatheredTimberEave","shopCharcoal",pt(a,aY-.084),pt(b,bY-.084),pt(b),pt(a),n);
   }
  }
  if(!front)return;
  face("gable-frieze","observedKamskayaTimberGableFrieze","seamConcrete",0,len,3.34,3.56,.017);
  if(d.lod==="far")return;
  for(const [j,t] of [.312,.645].entries()){
   const x=len*t;
   face("trim"+j,"observedKamskayaPaintedWindowSurround","chalk",x-.555,x+.555,1.08,2.78,.009);
   inset("sash"+j,"smokeGlass",x,.882,1.215,2.565,"frame",2);
   if(d.lod==="near"){
    face("upper-trim"+j,"observedKamskayaWindowPediment","sill",x-.59,x+.59,2.678,2.80,.037);
    face("sill"+j,"observedKamskayaPaintedWindowSill","sill",x-.58,x+.58,1.045,1.109,.035);
   }
  }
  face("attic-surround","observedKamskayaAtticVentSurround","panelConcrete",len*.50-.247,len*.50+.247,4.35,5.04,.013);
  inset("attic","shopCharcoal",len*.50,.36,4.455,4.958,"baseGray",1);
 };
 const [a,u,m,j,b]=p.facade,[c,h,n,v,e]=p.rear;
 if(!a||!u||!m||!j||!b||!c||!h||!n||!v||!e)throw Error("Invalid Kamskaya blue house receipt");
 face("street-gable",[a,u,m],true);
 face("street-outshot",[j,b],false);
 face("north-return",[b,c],false);
 face("rear-outshot",[c,h],false);
 face("rear-gable",[n,v,e],false);
 face("south-return",[e,a],false);
 // Narrow boardwork strip above the roof of the actual lower outshot.
 d.quad(k+".outshot-join","observedKamskayaBlueTimberSiding","kamskayaBlueTimber",pt(m),pt(n),pt(h),pt(j),[b[0]!-m[0]!,0,b[1]!-m[1]!]);
 for(const [a,b,c] of p.roofTriangles){
  if(!a||!b||!c)throw Error("Invalid Kamskaya blue roof");
  d.tri(k+".roof","observedKamskayaSlateGableAndOutshot","weatheredAnthraciteRoof",pt(a),pt(b),pt(c),[0,1,0]);
 }
 return true;
}