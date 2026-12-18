import type {Ink,Survey,XZ,XYZ} from "../../../../construction/observed-model";
import {bush} from "../../../../construction/street-plants";
import {roadSign} from "../../../../signs/public-street-signs";
import type {AreaTile,CM} from "../../area/types";
import {ringAt} from "./survey";
import {ringOutbound as reviewed} from "./outbound-survey";
import derived from "./outbound.generated.json";
type Plane=Readonly<{areaM2:number;triangles:readonly (readonly (readonly number[])[])[]}>;
const id="sadovoe.outbound.";
const roadY=.025;
const turfY=.004;
const fromMm=(p:readonly number[],y:number):XYZ=>[p[0]!/1000,y,p[1]!/1000];
const along=(a:XZ,b:XZ,t:number):XZ=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
const crown=(p:XZ,y:number):XYZ=>[p[0],y,p[1]];
function slab(d:Survey,k:string,kind:string,ink:Ink,y:number,p:Plane){
 for(const [a,b,c] of p.triangles)if(a&&b&&c)d.tri(id+k,kind,ink,fromMm(a,y),fromMm(b,y),fromMm(c,y),[0,1,0]);
 return p.areaM2;
}
function contains(p:XZ,rings:readonly (readonly CM[])[]){
 let result=false;const e=p[0]*100,n=p[1]*100;
 for(const r of rings)for(let a=r.at(-1),i=0;i<r.length;i++){
  const b=r[i]!;
  if(a&&(a[1]>n)!==(b[1]>n)&&e<a[0]+(b[0]-a[0])*(n-a[1])/(b[1]-a[1]))result=!result;
  a=b;
 }
 return result;
}
/** Short low concrete kerbs follow the recorded road edge and the two
 * photographed returns, cutting clear gaps at the shared drive and walk. */
function curbRun(d:Survey,k:string,path:readonly XZ[]){
 let count=0;
 for(let i=1;i<path.length;i++){
  const a=path[i-1]!,b=path[i]!,dx=b[0]-a[0],dn=b[1]-a[1],len=Math.hypot(dx,dn);
  if(len<.055)continue;
  const f:XZ=[dx/len,dn/len],s:XZ=[-f[1],f[0]];
  d.box(id+"curb."+k+"."+i,"publicCurb","sill",crown(along(a,b,.5),.0665),f,s,len+.014,.083,.136);
  if(d.lod==="near"){
   const pieces=Math.max(1,Math.round(len/.77));
   for(let m=1;m<pieces;m++){
    const q=along(a,b,m/pieces),end=(u:number,v:number):XYZ=>[q[0]+u*f[0]+v*s[0],.1088,q[1]+u*f[1]+v*s[1]];
    d.quad(id+"curbJoint."+k+"."+i+"."+m,"curbJoint","seamConcrete",
      end(-.004,-.064),end(.004,-.064),end(.004,.064),end(-.004,.064),[0,1,0]);
   }
  }
  count++;
 }
 return count;
}
function roadCurb(d:Survey,k:string,from:number,to:number,off:number){
 const steps=Math.ceil(Math.abs(to-from)/2.70);
 return curbRun(d,k,Array.from({length:steps+1},(_,i)=>ringAt(from+(to-from)*i/steps,off)));
}
/** The rail is a proper shared full-length public roadside builder with
 * geometric diamonds and slim posts. It is not a solid site barrier or a
 * simple X exactly repeated at right angles through paths. */
function fence(d:Survey,path:readonly XZ[]){
 const sides=d.lod==="near"?5:4,mat:Ink="zinc";
 for(const [i,p] of path.entries()){
  d.rod(id+"guard.post."+i,"publicFencePost",mat,crown(p,turfY),crown(p,.868),.038,.036,sides);
 }
 for(let i=1;i<path.length;i++){
  const a=path[i-1]!,b=path[i]!,k=id+"guard.panel."+i;
  const w=(t:number,h:number)=>crown(along(a,b,t),h);
  const rod=(s:string,kind:string,A:XYZ,B:XYZ,r:number)=>d.rod(k+s,kind,mat,A,B,r,r,sides);
  rod(".upper","publicFenceRail",w(0,.804),w(1,.804),.023);
  rod(".lower","publicFenceRail",w(0,.212),w(1,.212),.016);
  const p=[w(.076,.511),w(.48,.786),w(.925,.511),w(.49,.230)] as const;
  for(let j=0;j<4;j++)rod(".rhombus."+j,"publicFenceDiamond",p[j]!,p[(j+1)%4]!,d.lod==="far"?.011:.014);
  if(d.lod==="near"){
   // Visually repeated small support stays out near the welded ends.
   rod(".westWeld","publicFenceBrace",w(0,.214),w(.076,.511),.012);
   rod(".eastWeld","publicFenceBrace",w(1,.802),w(.925,.511),.012);
  }
 }
 return path.length-1;
}
/** Pure paint: the two sides of one photographed raised-feature location,
 * not an invented hump mesh, extra traffic behavior or a duplicate zebra. */
function calmPaint(d:Survey){
 let count=0;
 for(const s of reviewed.calm){
  const a=ringAt(s.e-1),b=ringAt(s.e+1),len=Math.hypot(b[0]-a[0],b[1]-a[1]);
  const T:XZ=[(b[0]-a[0])/len,(b[1]-a[1])/len],N:XZ=[-T[1],T[0]],ori=ringAt(s.e,-.07);
  const p=(t:number,n:number):XYZ=>[ori[0]+t*T[0]+n*N[0],.045,ori[1]+t*T[1]+n*N[1]];
  for(let j=0;j<s.bands;j++){
   const y=(s.span-s.width)*(j/(s.bands-1)-.5),c=(j%2-.5)*.303,
    half=s.id==="west"?.108:.087,w=s.width/2;
   const ink:Ink=s.id==="west"&&j%5!==1?"roadPaintHistoricWhite":"roadPaintFadedWhite";
   d.quad(id+"calm."+s.id+"."+j,"trafficPaint",ink,p(c-half,y-w),p(c+half,y-w),p(c+half,y+w),p(c-half,y+w),[0,1,0]);count++;
  }
 }
 return count;
}
/** One game owner, shared by the archive preview and the streamed district.
 * Nothing here changes public topology, car placement or the archive store. */
export function drawSadovoeOutbound(d:Survey,tiles:readonly AreaTile[],cell?:string){
 const fact={outboundMouthM2:0,outboundGrassM2:0,outboundWornSoilM2:0,outboundCurbRuns:0,outboundFencePanels:0,outboundCalmSquares:0,outboundWarningBoards:0,outboundBushes:0};
 if(cell&&cell!==derived.owner)return fact;
 const tile=tiles.find(t=>t.available&&t.key===reviewed.tile);
 if(!tile)return fact;
 const has=(id:string,kind:string)=>tile.streets.some(x=>x.id===id&&x.kind===kind);
 if(!has(reviewed.road,"road"))return fact;
 fact.outboundCalmSquares=calmPaint(d);
 const g=has(reviewed.grass,"green"),sg=has(reviewed.eastGrass,"green");
 if(has(reviewed.drive,"road")){
  fact.outboundMouthM2=slab(d,"drive","road","roadWingTarmac",roadY,derived.mouth);
  fact.outboundCurbRuns+=curbRun(d,"westDrive",reviewed.westReturn);
  fact.outboundCurbRuns+=curbRun(d,"eastDrive",[...reviewed.eastReturn,ringAt(348.9,3.255)]);
 }
 if(g&&sg){
  fact.outboundGrassM2=slab(d,"turf","green","roadsideTurf",turfY,derived.turf);
  fact.outboundCurbRuns+=roadCurb(d,"north",348.9,371,3.255);
  if(has(reviewed.sourceWalk,"walk")){
   fact.outboundCurbRuns+=roadCurb(d,"southBefore",335.78,346.02,-3.249);
   fact.outboundCurbRuns+=roadCurb(d,"southAfter",347.93,370.92,-3.249);
  }
  fact.outboundWornSoilM2=slab(d,"tread","wornSoil","vergeDirtTread",turfY+.0025,derived.tread);
  const path=derived.guard.map(([e,n]):XZ=>[e!,n!]);
  fact.outboundFencePanels=fence(d,path);
  for(const w of reviewed.warning){
   const [e,n]=w.position;roadSign(d,id+"warning."+w.id,"hump-board",e,n,w.yaw,true,w.height);fact.outboundWarningBoards++;
  }
  for(const b of reviewed.bushes)if(tile.streets.some(x=>x.id===reviewed.grass&&x.kind==="green"&&x.polys?.some(p=>contains(b.position,p.rings)))){
   const [e,n]=b.position;bush(d,id+"shrub."+b.id,e,n,b.size,true);fact.outboundBushes++;
  }
 }
 return fact;
}
