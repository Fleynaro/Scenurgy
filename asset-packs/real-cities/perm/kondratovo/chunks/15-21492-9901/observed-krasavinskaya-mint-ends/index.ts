import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";
type Wall=readonly [number,number,number,number,number,number];
type Interval=readonly [number,number,Ink,string];
type RoofRef={native:Wall;type:"painted-end"|"window-end"|"loggia-link";refs:readonly string[]};
const a="2025-09-15:",b="2026-09-15:";
export const krasavinskayaMintEnds:Readonly<Record<number,RoofRef>>={
 1:{native:[0,27,918.113,1273.635,928.266,1281.253],type:"painted-end",
  refs:[a+"1408505908_648868765_23_1758789705"]},
 4:{native:[0,27,893.312,1326.660,890.138,1330.784],type:"loggia-link",
  refs:[a+"1408500176_648861554_23_1758789720",b+"1408501077_648863461_23_1788409668"]},
 6:{native:[0,27,891.724,1332.054,883.789,1341.889],type:"window-end",
  refs:[a+"1408500176_648861554_23_1758789720",b+"1408501077_648863461_23_1788409668"]},
};

/** Existing independent exterior planes. Where observed, retain the mint
 * paint field and enclosed bay divisions; no source photo is a texture. */
export function paintKrasavinskayaMintEnds(s:Survey,id:string,index:number,wall:Wall,origin:XZ){
 const q=krasavinskayaMintEnds[index];
 if(!q||id!=="1562720954"||s.lod==="far"||s.baseFacadeLod==="far"||s.wholeDistrictPreview)return false;
 if(wall.some((x,i)=>Math.abs(x-q.native[i]!)>.0031))return false;
 const [lo,hi,x,z,X,Z]=wall,dx=X-x,dz=Z-z,L=Math.hypot(dx,dz),H=hi-lo,t:XYZ=[dx/L,0,dz/L],n:XYZ=[dz/L,0,-dx/L];
 const p=(u:number,y:number,d=0):XYZ=>[x-origin[0]+u*t[0]-d*n[0],lo+y,z-origin[1]+u*t[2]-d*n[2]];
 const near=s.baseFacadeLod==="near",key="kondratovo.krasavinskaya.mintEnds."+id+".w"+index;
 let serial=0;
 function tile(a:number,b:number,y:number,Y:number,ink:Ink,kind:string){
  if(b-a<1e-5||Y-y<1e-5)return;
  const g=key+"."+kind+"."+serial++,d=near&&kind==="mintEndGlazing"?.074:0;
  s.quad(g,kind,ink,p(a,y,d),p(b,y,d),p(b,Y,d),p(a,Y,d),n);
  if(d){
   s.quad(g+".left","mintEndReveal","frame",p(a,y),p(a,y,d),p(a,Y,d),p(a,Y),t);
   s.quad(g+".right","mintEndReveal","frame",p(b,y),p(b,y,d),p(b,Y,d),p(b,Y),[-t[0],0,-t[2]]);
   s.quad(g+".head","mintEndReveal","seamConcrete",p(a,Y),p(b,Y),p(b,Y,d),p(a,Y,d),[0,-1,0]);
   s.quad(g+".sill","mintEndReveal","sill",p(a,y),p(b,y),p(b,y,d),p(a,y,d),[0,1,0]);
  }
 }
 function row(y:number,Y:number,base:Ink,r:readonly Interval[]=[]){
  let x=0;
  for(const [a,b,ink,kind] of [...r].sort((a,b)=>a[0]-b[0])){
   const begin=Math.max(x,a),end=Math.min(L,b);
   if(end<=begin)continue;
   tile(x,begin,y,Y,base,"mintEndPanel");tile(begin,end,y,Y,ink,kind);x=end;
  }
  tile(x,L,y,Y,base,"mintEndPanel");
 }
 const plinth=.67,cap=26.67;
 tile(0,L,0,plinth,"civicFoundation","mintEndPlinth");
 if(q.type==="painted-end"){
  // A pastel block, with only the broad blurred ochre corner still visible.
  // Unequal polygons are wholly disjoint and reconstruct only broad color.
  const y=15.12,y1=16.78,m=20.72;
  for(const [a,b] of [[plinth,3.8],[3.8,6.65],[6.65,9.54],[9.54,12.33],[12.33,y]] as const){
   tile(0,L,a,b-.024,"chalk","mintEndBlindCladding");
   tile(0,L,b-.024,b,"seamConcrete","mintEndJoint");
  }
  if(near){
   const A=p(0,y),B=p(L,y),C=p(L,cap),D=p(0,cap),q0=p(L*.34,y1),q1=p(L*.40,m),
    q2=p(0,m),q3=p(L*.69,y),q4=p(L*.83,y1),q5=p(L*.71,m+1.4);
   const shapes:readonly [Ink,XYZ,XYZ,XYZ][]= [
    ["civicLime",A,q3,q0],["civicYellow",A,q0,q2],["civicLime",q0,q1,q2],
    ["civicGreen",q2,q1,D],["civicGreen",q1,C,D],["civicGreen",q1,q5,C],
    ["civicGreen",q5,B,C],["civicLime",q3,B,q4],["civicYellow",q3,q4,q0],
    ["civicGreen",q4,B,q5],["civicGreen",q0,q4,q5],["civicGreen",q0,q5,q1],
   ];
   for(const [ink,a,b,c] of shapes)s.tri(key+".pigment."+serial++,"mintEndVisiblePigment",ink,a,b,c,n);
  }else{
   tile(0,L,y,y1,"civicLime","mintEndVisiblePigment");
   tile(0,L,y1,cap,"civicGreen","mintEndVisiblePigment");
  }
 }else{
  const loggia=q.type==="loggia-link",floor=(cap-plinth)/9;
  for(let f=0;f<9;f++){
   const y=plinth+f*floor,Y=y+floor,green=f>=5&&!loggia,m:Ink=green?"civicGreen":"chalk",
    groups:readonly (readonly [number,number,number])[]=loggia?[[.09,.93,6]]:[[.091,.232,2],[.417,.564,2],[.741,.895,2]];
   const gaps:Interval[]=[];
   for(const [a,b,k] of groups){
    const count=near?k:k===6?2:1,span=(b-a)*L/count,bar=near?.052:.091;
    for(let i=0;i<count;i++){
     const x=a*L+i*span,X=x+span;
     gaps.push([x,x+bar,"frame","mintEndMullion"],[x+bar,X-bar,(i+f)%9===4?"glass3":(i+f)%6===1?"curtain":"glass","mintEndGlazing"],
      [X-bar,X,"frame","mintEndMullion"]);
    }
   }
   const y0=y+.87,y1=y+(loggia?2.36:2.08),
    sk:Interval[]=loggia?[[L*.09,L*.93,"panelConcrete","mintEndSilverSpandrel"]]:[];
   row(y,y0,m,sk);row(y0,y1,m,gaps);row(y1,Y-.026,m,sk);
   tile(0,L,Y-.026,Y,"sill","mintEndPanelJoint");
  }
 }
 tile(0,L,cap,H,"sill","mintEndCoping");
 return true;
}
