import type {Survey,Ink,XYZ,XZ} from "../../../../../construction/observed-model";

interface SignedOutbuilding {
 readonly id:string;
 readonly parts:readonly {readonly id:string;readonly h:number;readonly minH:number;
  readonly polys:readonly {readonly rings:readonly (readonly (readonly number[])[])[];readonly roof:readonly number[]}[]}[];
}
export const eastSmallPublicEvidence={
 tile:"15/21492/9901",
 retailUtility:{id:"6986103190",station:"1408513329_648886635_23_1758789994",
  visible:"Grey low utility shell at the retail curb; other views do not establish doors or windows"},
 shelter:{id:"6984818400",stations:["1408526201_648897732_23_1788418511","1408524562_648896811_23_1758788945"],
  visible:"Two street views of an open waiting shelter with a dark frame, canopy, light glass and a bench"},
 service:{id:"6981279280",station:"1408528079_648887724_23_1788415127",
  checkedButOccluded:"1408530338_648890285_23_1788415632",
  visible:"Near white-grey service module with a blue vertical panel join, seen from the courtyard; no readable entry"},
};
const up:XYZ=[0,1,0];
const mid=(a:XZ,b:XZ):XZ=>[(a[0]+b[0])/2,(a[1]+b[1])/2];

/** Use the exact source corner and cap triangle positions even for the open shelter.
 * The old sealed-shell representation remains a distinct archive mode. */
export function drawEastSmallPublic(d:Survey,source:SignedOutbuilding,flavor:"service"|"shelter"|"retailUtility",center=false){
 const part=source.parts[0]!,poly=part.polys[0]!,ring=poly.rings[0]!;
 const top=part.h,y=part.minH,dims=ring.map(p=>[p[0]!/100,p[1]!/100] as XZ);
 const bounds=[Math.min(...dims.map(p=>p[0])),Math.min(...dims.map(p=>p[1])),Math.max(...dims.map(p=>p[0])),Math.max(...dims.map(p=>p[1]))] as const;
 const [cx,cz]:XZ=center?[(bounds[0]+bounds[2])*.5,(bounds[1]+bounds[3])*.5]:[0,0];
 const base=dims.map(p=>[p[0]-cx,p[1]-cz] as XZ);
 const P=(u:number,h:number):XYZ=>[base[u]![0],h,base[u]![1]];
 const key="archiveEastMid."+source.id+"."+part.id+".0";
 const id=key+".observed";
 const fine=d.lod==="near"&&d.baseFacadeLod==="near";
 const far=d.lod==="far";
 const retail=flavor==="retailUtility";
 for(let i=0;i<poly.roof.length;i+=3)d.tri(key+".roof","archiveRoof",retail?"fadedZincRoof":"weatheredAnthraciteRoof",
  P(poly.roof[i]!,top),P(poly.roof[i+1]!,top),P(poly.roof[i+2]!,top),up);

 if(flavor!=="shelter"){
  const winding=Math.sign(base.reduce((acc,p,i)=>{const q=base[(i+1)%base.length]!;return acc+p[0]*q[1]-p[1]*q[0];},0));
  for(let i=0;i<base.length;i++){
   const j=(i+1)%base.length,a=base[i]!,b=base[j]!,e=b[0]-a[0],n=b[1]-a[1],L=Math.hypot(e,n);
   const v:XZ=[winding*n/L,-winding*e/L],t:XZ=[e/L,n/L],normal:XYZ=[v[0],0,v[1]];
   d.quad(key+".wall0."+i,"observedServicePanel","baseGray",P(i,y),P(j,y),P(j,top),P(i,top),normal);
   const point=(u:number,h:number,k=.006):XYZ=>[a[0]+t[0]*u+v[0]*k,h,a[1]+t[1]*u+v[1]*k];
   const band=(s:string,kind:string,stock:Ink,x0:number,x1:number,y0:number,y1:number,z?:number)=>
    d.quad(id+"."+s+"."+i,kind,stock,point(x0,y0,z),point(x1,y0,z),point(x1,y1,z),point(x0,y1,z),normal);
   band("toe","servicePlinth","seamConcrete",0,L,y+.011,y+.16);
   band("eave","serviceCapping",retail?"fadedZincRoof":"weatheredAnthraciteRoof",0,L,top-.098,top);
   // Photo is the north-east side (outward 55 degrees). A blue seam is not
   // assumed to be a door. All other sides retain neutral closed sheets.
   if(!retail&&i===0)band("blue-join","servicePaintedJoint","darkBlue",L*.506-.065,L*.506+.065,y+.15,top-.060,.009);
   if(fine&&(!retail||i===3)){
    for(let k=1,n=Math.max(2,Math.round(L/1.26));k<n;k++){
     const x=L*k/n;if(!retail&&i===0&&Math.abs(x-L*.506)<.13)continue;
     band("light-seam-"+k,"serviceMetalJoint","sill",x-.013,x+.013,y+.16,top-.11);
    }
   }
  }
 }else{
  const a=base[0]!,b=base[1]!,c=base[2]!,e=base[3]!,front=mid(a,b),back=mid(c,e),C=mid(front,back);
  const L=Math.hypot(a[0]-b[0],a[1]-b[1]),D=Math.hypot(front[0]-back[0],front[1]-back[1]);
  const t:XZ=[(b[0]-a[0])/L,(b[1]-a[1])/L],n:XZ=[-t[1],t[0]];
  const F=(u:number,h:number,v:number):XYZ=>[C[0]+u*t[0]+v*n[0],h,C[1]+u*t[1]+v*n[1]];
  const box=(tag:string,kind:string,ink:Ink,u:number,h:number,v:number,w:number,y:number,n:number)=>
   d.box(id+"."+tag,kind,ink,F(u,h,v),t,[-t[1],t[0]],w,y,n);
  const depth=D*.5,edge=L*.5;
  d.quad(id+".canopy.soffit","busShelterCanopy","shopCharcoal",P(0,top-.092),P(1,top-.092),P(2,top-.092),P(3,top-.092),[0,-1,0]);
  for(let i=0;i<4;i++){
   const j=(i+1)%4,v=base[i]!,w=base[j]!,dx=w[0]-v[0],dz=w[1]-v[1],l=Math.hypot(dx,dz);
   d.quad(id+".roof-edge."+i,"busShelterFascia","shopCharcoal",P(i,top-.14),P(j,top-.14),P(j,top),P(i,top),[-dz/l,0,dx/l]);
  }
  for(const [j,u] of [-edge+.13,edge-.13].entries())for(const [k,v] of [-depth+.103,depth-.103].entries()){
   box("post."+j+"."+k,"transitFrame","weatheredAnthraciteRoof",u,(top-.14+y)/2,v,.093,top-.14-y,.09);
   if(fine)box("post_shoe."+j+"."+k,"transitMetalFoot","seamConcrete",u,y+.051,v,.121,.104,.126);
  }
  const seatZ=-depth+.47,seatY=y+.45;
  box("seat.base","busShelterBench","shopCharcoal",0,seatY,seatZ,L*.69,.086,.36);
  for(const [j,k] of [-.24,.24].entries())box("seat.leg."+j,"busShelterBenchLeg","seamConcrete",k*L,y+.207,seatZ,.077,.41,.30);
  if(!far){
   // The archive mass is replaced ONLY in panorama mode. Rear and end
   // glazing retain optical transparency; nothing blocks the front egress.
   const v=-depth+.104,w=edge-.16,next=depth-.11,y0=y+.24,y1=top-.18;
   d.quad(id+".clear-rear","transitGlazing","transitClearGlazing",F(-w,y0,v),F(w,y0,v),F(w,y1,v),F(-w,y1,v),[n[0],0,n[1]]);
   for(const [i,s] of [-1,1].entries()){
    const u=w*s;
    d.quad(id+".clear-end."+i,"transitGlazing","transitClearGlazing",F(u,y0,v),F(u,y0,next),F(u,y1,next),F(u,y1,v),[s*t[0],0,s*t[1]]);
    box("end-frame."+i,"transitFrame","weatheredAnthraciteRoof",u,y0-.028,0,.048,.049,D-.23);
   }
   box("back.bottom-rail","transitFrame","weatheredAnthraciteRoof",0,y0-.026,v,L-.25,.048,.055);
   const mids=fine?[-.25,0,.25]:[0];
   for(const [i,u] of mids.entries())box("back.mullion."+i,"transitFrame","weatheredAnthraciteRoof",u*L,(y0+y1)/2,v,.047,y1-y0,.055);
   if(fine){
    for(const [i,q] of [-.11,0,.11].entries())box("seat.slats."+i,"transitBenchSlat","shopWalnut",0,seatY+.045,seatZ+q,L*.67,.032,.093);
    box("notice.case","transitNotice","fadedZincRoof",.306*L,y+1.23,v+.045,.29,.41,.065);
   }
  }
 }
 return {sourceGroup:source.id,sourcePartCount:source.parts.length,maxHeightM:part.h,sourceFrame:"perm-kondratovo-enu-v1",
  sourceEntranceCount:0,modeledEntrances:0,modeledWindows:0,
  evidence:flavor==="shelter"?"archived footprint and two public shelter views":retail?"archived envelope and observed grey service face":"archived envelope and visible blue-grey service face"};
}
