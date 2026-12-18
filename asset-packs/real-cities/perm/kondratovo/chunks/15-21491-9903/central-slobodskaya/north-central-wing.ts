import {Survey,type Ink,type XYZ,type XZ} from "../../../../../construction/observed-model";
import type {roughOwner} from "../../../construction/rough-owner";

const row="1580381874",canopy="6986060820";
const houses={
 [row]:[[620.22,-137.52],[621.49,-123.23],[632.28,-124.18],[631.01,-138.78]],
 [canopy]:[[592.60,-142.92],[592.29,-148.95],[588.48,-148.31],[588.79,-142.60]],
} as const;
export const northCentralWingEvidence={
 [row]:{part:"6986059010",control:"1580381274",photos:["1408469336_649012376_23_1759224452","1408472503_649012701_23_1759224458"],basis:"separate upper archive part; visible windows and twin dark dormers only"},
 [canopy]:{part:"6986060820",photos:["1408466281_649012050_23_1759224444","1408469336_649012376_23_1759224452"],basis:"the forecourt roof appears above the hedge; its low slope is visible but columns and enclosure below are obscured"},
} as const;
const P=(q:XZ,y:number):XYZ=>[q[0],y,q[1]];
const blend=(a:XZ,b:XZ,t=.5):XZ=>[a[0]*(1-t)+b[0]*t,a[1]*(1-t)+b[1]*t];
function frame(a:XZ,b:XZ){
 const l=Math.hypot(b[0]-a[0],b[1]-a[1]),d:XZ=[(b[0]-a[0])/l,(b[1]-a[1])/l],out:XZ=[-d[1],d[0]],n:XYZ=[out[0],0,out[1]];
 return {l,n,d,out,pt:(u:number,y:number,v=0):XYZ=>[a[0]+u*d[0]+v*out[0],y,a[1]+u*d[1]+v*out[1]]};
}
function plate(s:Survey,key:string,a:XZ,b:XZ){
 const t=frame(a,b);
 return {...t,rect:(kind:string,ink:Ink,l:number,r:number,y0:number,y1:number,z=0)=>
  s.quad(key+"."+kind,kind,ink,t.pt(l,y0,z),t.pt(r,y0,z),t.pt(r,y1,z),t.pt(l,y1,z),t.n)};
}
class NorthPartPass extends Survey {
 constructor(readonly out:Survey,readonly key:string,readonly front?:number){super(out.lod);}
 override tri(id:string,k:string,ink:Ink,a:XYZ,b:XYZ,c:XYZ,away?:XYZ,cn?:readonly [XYZ,XYZ,XYZ]){
  if(id===this.key+".cap"||(this.front!==undefined&&id.startsWith(this.key+".r0.w"+this.front+".")))return;
  this.out.tri(id,k,ink,a,b,c,away,cn);
 }
}
function drawRow(s:Survey){
 const [a,b,c,d]=houses[row],tag="northCentralPhotographicWing."+row;
 const {l,n,d:du,pt,rect}=plate(s,tag+".south",d,a);
 const h=8,ridge=10.16,roof:Ink="weatheredAnthraciteRoof",u=blend(a,b,.49),v=blend(d,c,.49);
 s.quad(tag+".southRoof","observedPitchedRowRoof",roof,P(d,h),P(a,h),P(u,ridge),P(v,ridge),[0,1,0]);
 s.quad(tag+".northRoof","observedPitchedRowRoof",roof,P(b,h),P(c,h),P(v,ridge),P(u,ridge),[0,1,0]);
 s.tri(tag+".roofLeftEnd","observedLowRoofGable","honey",P(a,h),P(u,ridge),P(b,h),frame(a,b).n);
 s.tri(tag+".roofRightEnd","observedLowRoofGable","honey",P(c,h),P(v,ridge),P(d,h),frame(c,d).n);
 rect("streetBrick","goldBrick",0,l,0,h);
 rect("shadowCornice","shopCharcoal",0,l,h-.21,h,.067);
 // This original part sits over a separate, already-modelled six-metre row.
 // No doors, garages or terraces are assigned to the upper layer.
 for(const [i,t] of [.26,.72].entries()){
  const x=l*t,w=i===0?1.66:1.75;
  rect("narrowDarkTrim."+i,"shopWalnut",x-w*.5,x+w*.5,6.68,7.61,.031);
  const bays=s.lod==="far"?1:2;
  for(let k=0;k<bays;k++){
   const L=x-w*.5+w*k/bays;
   rect("northRowTransomGlass."+i+"."+k,k?"glass2":"smokeGlass",L+.069,L+w/bays-.069,6.74,7.55,.051);
  }
  if(s.lod!=="far")rect("lowerStoneSill."+i,"stone",x-w*.5-.05,x+w*.5+.05,6.65,6.71,.072);
 }
 // Dormer cheeks intersect the main roof with continuous siding and rely
 // on the pitched plane behind them; no disconnected box above the tiles.
 for(const [i,t] of [.24,.68].entries()){
  const x=l*t,w=i===0?1.86:2.08,y=8.47,top=9.51,peak=10.18,front=-1.43,back=-3.78,B=top+.23;
  const A=pt(x-w/2,y,front),J=pt(x+w/2,y,front),C=pt(x+w/2,top,front),D=pt(x-w/2,top,front),M=pt(x,peak,front);
  s.quad(tag+".dormerFront."+i,"observedDormerFront","shopCharcoal",A,J,C,D,n);
  s.tri(tag+".dormerGable."+i,"observedDormerGable","shopCharcoal",D,C,M,n);
  s.quad(tag+".dormerLeftCheek."+i,"observedDormerCheek","shopCharcoal",A,D,pt(x-w/2,B,back),pt(x-w/2,9.12,back),[-du[0],0,-du[1]]);
  s.quad(tag+".dormerRightCheek."+i,"observedDormerCheek","shopCharcoal",J,pt(x+w/2,9.12,back),pt(x+w/2,B,back),C,[du[0],0,du[1]]);
  s.quad(tag+".dormerLeftSlope."+i,"observedDormerRoof",roof,D,M,pt(x,peak+.04,back),pt(x-w/2,B,back),[0,1,0]);
  s.quad(tag+".dormerRightSlope."+i,"observedDormerRoof",roof,M,C,pt(x+w/2,B,back),pt(x,peak+.04,back),[0,1,0]);
  rect("dormerWindowReveal."+i,"shopWalnut",x-w*.37,x+w*.37,y+.163,top-.125,front+.029);
  const bays=s.lod==="far"?1:3;
  for(let k=0;k<bays;k++){
   const W=w*.74/bays,U=x-w*.37+k*W;
   rect("observedDormerWindowPane."+i+"."+k,k===1?"curtain":"glass2",U+.043,U+W-.043,y+.204,top-.166,front+.044);
  }
 }
}
function drawCanopy(s:Survey){
 const [a,b,c,d]=houses[canopy],y0=3.0,y1=3.38,t="northCentralPhotographicWing."+canopy;
 // Visible dark metal roof only. Lower walls stay as a neutral archive proxy,
 // because the branches and solid fence obscure the construction beneath it.
 const A=P(a,y1),B=P(b,y0),C=P(c,y0),D=P(d,y1);
 s.quad(t+".observedMetalCover","observedLowMetalCanopyRoof","agedBrownRibbedMetal",A,B,C,D,[0,1,0]);
 const p=(a:XYZ):XYZ=>[a[0],3,a[2]];
 for(const [a,b] of [[A,B],[C,D],[D,A]] as const){
  s.quad(t+".roofFascia","observedDarkCanopyFascia","shopCharcoal",p(a),p(b),b,a,frame([a[0],a[2]],[b[0],b[2]]).n);
 }
}
export function placeNorthCentralWing(s:Survey,id:string,owner:ReturnType<typeof roughOwner>){
 if(id!==row&&id!==canopy)return undefined;
 const route=new NorthPartPass(s,"rough"+id+".p0.d0",id===row?3:undefined);
 const r=id===row?owner.placeBase(route):owner.place(route,"archive");
 if(id===row)drawRow(s);else drawCanopy(s);
 return r;
}
