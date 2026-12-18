import sourceCell from "../../../stream-data/cells/x4-z2.json";
import {roughNortheast} from "../../../rough-ne/shell";
import {Survey,type XYZ,type XZ,type Ink} from "../../../../../construction/observed-model";
import roof from "./1580394794.roof.json";

// One original owner. The upper direction remains visible even where the
// facade API's best lower crops are obscured by vehicles or trees.
const base=roughNortheast(sourceCell,{
 id:"1580394794",class:"dwelling",boundary:"border",numbers:["42"],residentialParts:["1580394794"],
 photo:"ochre-clipped-gable",stations:["1408445695_648971941_23_1758789085","1408447735_648969718_23_1758789082","1408443369_648974378_23_1758789088"],
});
export const slobodskaya42Roof=roof;
const root="kondratovo.ne.1580394794.p1580394794.s0.";
const ring:XZ[]=base.source.parts[0]!.polys[0]!.rings[0]!.map(p=>[p[0]/100,p[1]/100]);
const centre:XZ=[(Math.min(...ring.map(v=>v[0]))+Math.max(...ring.map(v=>v[0])))*.5,
 (Math.min(...ring.map(v=>v[1]))+Math.max(...ring.map(v=>v[1])))*.5];
const up:XYZ=[0,1,0];
const sign=Math.sign(ring.reduce((s,p,i)=>{const q=ring[(i+1)%ring.length]!;return s+p[0]*q[1]-p[1]*q[0];},0));
type Bay=readonly [number,number,number,number,number];
const bays:Readonly<Record<number, readonly Bay[]>>={
 0:[[.128,.448,3.98,5.55,2]],
 7:[[.352,.572,5.89,7.19,1],[.638,.914,5.40,7.17,2]],
 8:[[.530,.848,5.62,7.16,1]],
};
function draw(s:Survey,local:boolean){
 const o=local?centre:[0,0];
 const vtx=(p:readonly number[]):XYZ=>[p[0]!-o[0]!,p[1]!,p[2]!-o[1]!];
 let windows=0;
 for(const [a,b,c] of roof.roof)s.tri(root+"roof","observedBrokenSlopeRoof","brownSlateRoof",vtx(a!),vtx(b!),vtx(c!),up);
 for(const [i,a] of ring.entries()){
  const b=ring[(i+1)%ring.length]!,dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz),n:XZ=[sign*dz/l,-sign*dx/l];
  const away:XYZ=[n[0],0,n[1]], id=prefix(i);
  const P=(u:number,y:number,d=0):XYZ=>[a[0]+u*dx+d*n[0]-o[0]!,y,a[1]+u*dz+d*n[1]-o[1]!];
  const bound=roof.borders[i]!,uAt=(p:readonly number[])=>((p[0]!-a[0])*dx+(p[2]!-a[1])*dz)/(l*l);
  const yAt=(u:number)=>{
   for(let j=1;j<bound.length;j++){
    const a=bound[j-1]!,b=bound[j]!,low=uAt(a),hi=uAt(b);
    if(u<=hi+1e-7&&hi>low)return a[1]!+(b[1]!-a[1]!)*((u-low)/(hi-low));
   }
   return bound.at(-1)![1]!;
  };
  const rect=(tag:string,ink:Ink,u:number,v:number,lo:number,hi:number,d=.0)=>{
   if(v>u+1e-4&&hi>lo+1e-4)s.quad(id+"."+tag,tag,ink,P(u,lo,d),P(v,lo,d),P(v,hi,d),P(u,hi,d),away);
  };
  const finish:Ink=i===0||i===1||i>=7?"warmBrick":"pale";
  for(let j=1;j<bound.length;j++){
   const a=bound[j-1]!,b=bound[j]!,l=uAt(a),r=uAt(b);
   if(r-l<1e-7)continue;
   s.quad(id+".shell","sourceExactCottageWall",finish,P(l,0),P(r,0),vtx(b),vtx(a),away);
   if(i===1||i>=7)s.quad(id+".coping","observedWestRoofEdge","brownSlateRoof",
    P(l,a[1]!-.17,.048),P(r,b[1]!-.17,.048),P(r,b[1]!,.048),P(l,a[1]!,.048),away);
  }
  if(i===7){
   // The photographed dark lens over the upper openings is attached to
   // the timber roof edge; no enclosed porch or rear wall is fabricated.
   const a=.008,b=.989,m=.547,e=7.49,g=9.18,d=.42;
   s.quad(id+".witnessedDormer","witnessedDormerRoof","brownSlateRoof",P(a,e,-.022),P(a,e-.067,d),P(m,g-.068,d),P(m,g,-.022),up);
   s.quad(id+".witnessedDormer","witnessedDormerRoof","brownSlateRoof",P(m,g,-.022),P(m,g-.068,d),P(b,e-.067,d),P(b,e,-.022),up);
   s.tri(id+".witnessedDormerBoard","witnessedDormerBoard","agedBrownRibbedMetal",P(a,e-.067,d),P(b,e-.067,d),P(m,g-.068,d),away);
   s.quad(id+".dormerSoffit","observedAttachedSoffit","shopWalnut",P(a,e-.067,d),P(b,e-.067,d),P(b,e,-.022),P(a,e,-.022),[0,-1,0]);
  }
  if(s.lod==="far")continue;
  for(const [j,[a,b,y,ideal,nx]] of (bays[i]??[]).entries()){
   const top=Math.min(ideal,yAt(a)-.17,yAt(b)-.17);if(top-y<.27)continue;
   rect("glazingReveal"+j,"shopWalnut",a-.006,b+.006,y-.084,top+.070,.027);
   rect("glazingFrame"+j,"black",a-.002,b+.002,y-.033,top+.043,.041);
   rect("witnessedUpperGlazing"+j,j%2?"glass2":"smokeGlass",a+.003,b-.003,y+.025,top-.026,.053);
   if(s.lod==="near"){
    for(let k=1;k<nx;k++){const x=a+(b-a)*k/nx;rect("mullion"+j,"black",x-.0022,x+.0022,y,top,.062);}
    rect("sill"+j,"sill",a-.008,b+.008,y-.121,y-.070,.071);
   }
   windows++;
  }
 }
 if(s.lod!=="far")for(const [i,p] of roof.chimneys.entries()){
  const [x,y,z]=vtx(p),offset=i?.38:.47;
  s.box(root+"chimney"+i,"observedBrickStack","russet",[x,y+offset,z],[1,0],[0,1],i?.57:.62,1.30,.60);
  s.box(root+"chimneyCap"+i,"observedBrickStackCoping","darkBrick",[x,y+offset+.64,z],[1,0],[0,1],.68,.105,.67);
 }
 return {windows,doors:0,unknown:0};
}
const prefix=(i:number)=>root+"w0."+i;
const place=(s:Survey,mode:"panorama"|"archive"="panorama")=>mode==="archive"?base.place(s,mode):draw(s,false);
export const house={...base,place,card:{...base.card,build:(v:Readonly<Record<string,unknown>>)=>{
 const s=new Survey(v.lod==="far"?"far":v.lod==="mid"?"mid":"near");const f=draw(s,true);
 return s.model({"Source group":"1580394794","Photographed windows":f.windows,"Archive metres":6,
   "Evidence":"Public roofline and visible western bays only. Ground remains unobserved."});
}}};
