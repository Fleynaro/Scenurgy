import {observedCard,Survey,type XYZ,type XZ} from "../../../../../construction/observed-model";

/** A small exterior reconstruction, not a surveyed barrier or an access map.
 * The green mesh, frame and short pavement are visible from two dates. The
 * opening location is a metre-scale perspective fit to the 2026 base-of-post
 * observations, checked against the second view and unobstructed map surface.
 * Neither image text nor school enclosure, lock or operational state is copied. */
export const schoolGateEvidence={
 reference:["2026-09-15:1408507514_648907270_23_1788418860","2025-09-15:1408507435_648910266_23_1758788978"],
 registration:"approximate-from-two-public-panoramas",
 frame:"perm-kondratovo-enu-v1",
 post:[[970.154,889.04],[971.320,889.660]],
 context:"previously mapped civic exterior only; no inferred school perimeter or wayfinding",
} as const;

const [a,b]=schoolGateEvidence.post,dx=b[0]-a[0],dz=b[1]-a[1],opening=Math.hypot(dx,dz),half=opening/2;
const c:XZ=[(b[0]+a[0])/2,(b[1]+a[1])/2],t:XZ=[dx/opening,dz/opening],n:XZ=[t[1],-t[0]];
const cell="x"+Math.floor(c[0]/96)+"-z"+Math.floor(c[1]/96);
const posts=[-2.20,-half,half,2.10] as const;
const extents=[[-2.25,-.055],[-2.25,.055],[2.15,-.055],[2.15,.055],[-1,-.70],[1,-.70],[1,2.05],[-1,2.05]] as const;
const axes=extents.map(([u,v])=>[c[0]+t[0]*u+n[0]*v,c[1]+t[1]*u+n[1]*v]);
const bounds=[Math.min(...axes.map(p=>p[0]!))-.001,Math.min(...axes.map(p=>p[1]!))-.001,
 Math.max(...axes.map(p=>p[0]!))+.001,Math.max(...axes.map(p=>p[1]!))+.001] as const;
const tag="kondratovo.school.visuallyEstimatedGate";

function gate(s:Survey,local=false,detailed=true){
 const p=(u:number,y:number,v=0):XYZ=>[(local?0:c[0])+u*t[0]+v*n[0],y,(local?0:c[1])+u*t[1]+v*n[1]];
 const paved=.036;
 s.quad(tag+".apron","observedGateApron","pavement",p(-1,paved,-.70),p(1,paved,-.70),p(1,paved,2.05),p(-1,paved,2.05),[0,1,0]);
 if(!detailed)return {sourceGroup:"approx-school-gate",fenceSections:0,apronM2:5.5,owner:cell};
 const face:XYZ=[n[0],0,n[1]];
 for(const [i,u] of posts.entries()){
  const y=Math.abs(u)<.9?paved:0;
  s.box(tag+".post."+i,"observedGreenGatePost","weatheredTealRoof",p(u,y+1.12),t,n,.066,2.24,.068);
 }
 const mesh=(part:string,a:number,b:number,y0:number,y1:number)=>{
  // Thin colour-bearing strips on each side avoid a near three-dimensional
  // cylinder for every wire. The two sides are separated by just 4 mm.
  for(const sign of [-1,1]){
   const v=sign*.002,normal:XYZ=[face[0]*sign,0,face[2]*sign];
   s.quad(part+sign,"weldedFenceWire","weatheredGreenRoof",p(a,y0,v),p(b,y0,v),p(b,y1,v),p(a,y1,v),normal);
  }
 };
 for(let i=0;i<3;i++){
  const a=posts[i]!+.034,b=posts[i+1]!-.034,id=tag+".bay."+i,leaf=i===1;
  for(const y of s.lod==="far"?[.21,2.14]:[.21,1.10,2.14]){
   const name=leaf?"observedPedestrianGateFrame":"observedFenceFrame";
   s.box(id+".rail",name,"weatheredTealRoof",p((a+b)/2,y),t,n,b-a,.049,.044);
  }
  if(s.lod==="far")continue;
  const count=Math.ceil((b-a)/(s.lod==="near"?.079:.168)),w=s.lod==="near"?.006:.008;
  for(let j=1;j<count;j++){
   const u=a+(b-a)*j/count;mesh(id+".vertical."+j,u-w/2,u+w/2,.27,2.11);
  }
  const lines=s.lod==="near"?8:4;
  for(let j=1;j<lines;j++){
   const y=.28+1.82*j/lines;mesh(id+".horizontal."+j,a,b,y-w/2,y+w/2);
  }
 }
 return {sourceGroup:"approx-school-gate",fenceSections:3,apronM2:5.5,owner:cell};
}

const card=observedCard("perm-kondratovo-school-mesh-gate","Кондратово, фрагмент зелёной ограды","Пермь / Кондратово / Школьная",
 "Короткий фрагмент ограды и подхода по двум панорамам. Точка привязана приблизительно, не полная схема участка.",lod=>{
  const s=new Survey(lod),f=gate(s,true);return s.model(f);
 });
export const schoolObservedGate={bounds,cell,card,opening,span:posts[3]-posts[0],
 place:(s:Survey,gameCell?:string,detailed=true)=>gameCell===undefined||gameCell===cell?gate(s,false,detailed):undefined};
