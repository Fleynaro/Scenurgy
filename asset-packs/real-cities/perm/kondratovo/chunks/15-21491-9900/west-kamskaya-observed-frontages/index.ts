import {garageGroup} from "./verified-drive-garage-1580119664";
import {drawGoldHip,goldId} from "./gold-hip-2101831721";
import {drawBrickAnnex,annexId} from "./brick-annex-3904269000";
import {drawSheetShed,sheetId} from "./sheet-shed-4346476106";
import {drawGreenCompound,greenId} from "./green-gables-1580119224";
import {drawFlatBrick,redId} from "./flat-brick-6457162982";
import {whiteAttic} from "./white-attic-1580120834";
import {timberAttic} from "./timber-attic-3115225997";
import {northWestKamskayaInfillFrontages} from "./north-west-infill-frontages";
import {southWestKamskayaFrontages} from "./south-west-frontages";
import {olderWestKamskayaFrontages} from "./older-west-frontages";
import {middleWestKamskayaFrontages} from "./middle-west-frontages";
import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";
type Segment=readonly [number,number,number,number,number,number];
type Cap=readonly [number,number,number,number,number,number,number];
export type WestKamskayaShape={readonly walls:readonly (readonly number[])[];readonly tops:readonly (readonly number[])[];readonly plans:readonly (readonly number[])[]};
type Opening={u:number;y:number;w:number;h:number;kind:"window"|"door"|"panel"|"porch"|"vent";wall?:number;frame?:Ink;lights?:number};
export type WestKamskayaFrontageProfile={id:string;row:number;stations:readonly number[];front:number;peak:number;eave:number;frontInk:Ink;sideInk:Ink;gableInk:Ink;roof:Ink;roofAcross?:Ink;openings:readonly Opening[];canopy?:boolean;ridgeAt?:number;detailWall?:number;detailFrame?:Ink;bend?:{run:number;rise:number};clipGable?:{runM:number;rise:number};wallBands?:readonly {wall:number;top:number;ink:Ink}[];otherGable?:number;roofTrim?:Ink;frontQuoins?:Ink};
/** Publicly visible materials only. Aligned bearings separate the two adjacent
 * green-roof houses, and repeated photos establish each selected front. Values
 * are local opening proportions, not source layout or signed-height overrides. */
export const westKamskayaObservedFrontages=[
 {id:"1580153544",row:767,stations:[1759222625,1759222621],front:3,peak:6,eave:4.08,frontInk:"baseGray",sideInk:"baseGray",gableInk:"baseGray",roof:"weatheredAnthraciteRoof",
  openings:[{u:.26,y:3.74,w:1.04,h:1.30,kind:"window"},{u:.50,y:3.86,w:.58,h:1.43,kind:"window"},{u:.71,y:3.67,w:1.05,h:1.31,kind:"window"}]},
 {id:"2101832911",row:777,stations:[1759222615,1759222618],front:0,peak:5,eave:4.14,frontInk:"creamSlat",sideInk:"observedLarch",gableInk:"creamSlat",roof:"weatheredGreenRoof",
  openings:[{u:.33,y:3.09,w:.67,h:1.08,kind:"window"},{u:.59,y:3.22,w:.72,h:1.11,kind:"window"},{u:.14,y:2.96,w:.74,h:2.42,kind:"panel"}]},
 {id:"4123503962",row:778,stations:[1759222618,1759222615],front:0,peak:5,eave:2.63,frontInk:"stone",sideInk:"stone",gableInk:"observedLarch",roof:"weatheredTealRoof",
  openings:[{u:.50,y:3.53,w:1.58,h:.72,kind:"window"}]},
 {id:"1580153674",row:784,stations:[1759222604,1759222608],front:1,peak:6,eave:3.36,frontInk:"civicCream",sideInk:"civicCream",gableInk:"civicCream",roof:"brownSlateRoof",
  openings:[{u:.26,y:1.76,w:.68,h:1.12,kind:"window"},{u:.48,y:1.21,w:.89,h:2.12,kind:"door"},{u:.73,y:1.79,w:1.17,h:1.23,kind:"window"}],canopy:true},
] as const satisfies readonly WestKamskayaFrontageProfile[];
const plans:ReadonlyMap<string,WestKamskayaFrontageProfile>=new Map([...westKamskayaObservedFrontages,...middleWestKamskayaFrontages,...olderWestKamskayaFrontages,...southWestKamskayaFrontages,...northWestKamskayaInfillFrontages,whiteAttic,timberAttic].map(p=>[p.id,p]));
export const hasWestKamskayaObservedOpenings=(id:string)=>id===greenId||id===goldId||id===garageGroup||id===redId||id===annexId||(plans.get(id)?.openings.some(p=>p.kind==="window"||p.kind==="door")??false);
const at=(a:XZ,b:XZ,t:number):XZ=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];

/** Fold each exact original roof triangle at the observed ridge, leaving all
 * original projected boundaries unchanged, including the two clipped source
 * parts of #767. Full max height and source geometry stay signed. */
export function drawWestKamskayaObservedFrontage(s:Survey,id:string,g:WestKamskayaShape,o:XZ):boolean{
 if(id===greenId)return drawGreenCompound(s,g,o,drawProfile);
 if(id===goldId)return drawGoldHip(s,g,o);
 if(id===sheetId)return drawSheetShed(s,g,o);
 if(id===annexId)return drawBrickAnnex(s,g,o);
 if(id===redId)return drawFlatBrick(s,g,o);
 const p=plans.get(id);return !!p&&drawProfile(s,p,g,o);
}
function drawProfile(s:Survey,p:WestKamskayaFrontageProfile,g:WestKamskayaShape,o:XZ):boolean{
 const id=p.id;
 if(g.plans.length||g.walls.some(([lo,hi])=>lo!==0||hi!==p.peak)||g.tops.some(([y])=>y!==p.peak))return false;
 const walls=g.walls as readonly Segment[],tops=g.tops as readonly Cap[];
 const fw=walls[p.front];
 if(!fw||!tops.length)return false;
 const [, ,ax,az,bx,bz]=fw;
 const a:XZ=[ax,az],b:XZ=[bx,bz],w=Math.hypot(bx-ax,bz-az),u:XZ=[(bx-ax)/w,(bz-az)/w],n:XZ=[u[1],-u[0]],m=at(a,b,p.ridgeAt??.5);
 if(w<.01)return false;
 const distance=([x,z]:XZ)=>(x-m[0])*u[0]+(z-m[1])*u[1];
 const sides=tops.flatMap(([,a,b,c,d,e,f])=>[distance([a,b]),distance([c,d]),distance([e,f])]);
 const left=-Math.min(...sides),right=Math.max(...sides);
 if(Math.min(left,right)<.01)return false;
 const cuts=p.bend?[-left*p.bend.run,0,right*p.bend.run]:[0];
 const gableHeight=(v:XZ)=>{
  const d=distance(v),r=Math.min(1,Math.abs(d)/(d<0?left:right)),k=p.bend;
  const h=!k?1-r:r<k.run?1-(1-k.rise)*r/k.run:k.rise*(1-r)/(1-k.run);
  return p.eave+(p.peak-p.eave)*h;
 };
 // The half-hip clips only the photographed crown of the front gable.
 // It starts at the source frontage, reaches the signed peak inside the
 // roof and never introduces a new footprint or presumed back hip.
 const clippedHeight=([x,z]:XZ)=>p.clipGable?p.eave+(p.peak-p.eave)*(p.clipGable.rise+(1-p.clipGable.rise)*((a[0]-x)*n[0]+(a[1]-z)*n[1])/p.clipGable.runM):Infinity;
 const h=(v:XZ)=>Math.min(gableHeight(v),clippedHeight(v));
 const gableClearance=(v:XZ)=>clippedHeight(v)-gableHeight(v);
 const local=([x,z]:XZ,y:number):XYZ=>[x-o[0],y,z-o[1]];
 const k="kondratovo.west-kamskaya.observed.b"+id;
 for(const [i,[, ,x,z,X,Z]] of walls.entries()){
  const a:XZ=[x,z],b:XZ=[X,Z],normal:XYZ=[Z-z,0,x-X],front=i===p.front;
  const ink=front?p.frontInk:p.sideInk;
  let bottom=0;
  for(const band of p.wallBands?.filter(q=>q.wall===i)??[]){
   s.quad(k+".wall"+i+".band"+band.top,"observedFacingBand",band.ink,local(a,bottom),local(b,bottom),local(b,band.top),local(a,band.top),normal);
   bottom=band.top;
  }
  s.quad(k+".wall"+i,"observedCottageWall",ink,local(a,bottom),local(b,bottom),local(b,p.eave),local(a,p.eave),normal);
  const da=distance(a),db=distance(b),mid=cuts.map(v=>(v-da)/(db-da)).filter(t=>t>1e-8&&t<1-1e-8).sort((a,b)=>a-b);
  const pts=[a,...mid.map(t=>at(a,b,t)),b];
  if(p.clipGable)for(let j=pts.length-1;j>0;j--){
   const a=pts[j-1]!,b=pts[j]!,A=gableClearance(a),B=gableClearance(b);
   if(A*B<0)pts.splice(j,0,at(a,b,A/(A-B)));
  }
  for(let j=1;j<pts.length;j++){
   const a=pts[j-1]!,b=pts[j]!;
   s.quad(k+".roof-end"+i,"observedGableInfill",front||i===p.otherGable?p.gableInk:ink,local(a,p.eave),local(b,p.eave),local(b,h(b)),local(a,h(a)),normal);
   if(p.roofTrim){
    const offset=.010/Math.hypot(normal[0],normal[2]),edge=(v:XZ,y:number):XYZ=>local([v[0]+normal[0]*offset,v[1]+normal[2]*offset],y);
    s.quad(k+".folded-roof-edge"+i,"observedRoofEdge",p.roofTrim,edge(a,h(a)-.085),edge(b,h(b)-.085),edge(b,h(b)),edge(a,h(a)),normal);
   }
  }
  if(front&&p.frontQuoins&&s.lod!=="far"){
   const q=(r:number,y:number):XYZ=>{const [x,z]=at(a,b,r/w);return local([x+n[0]*.013,z+n[1]*.013],y)};
   // Pigmented corner brick, not a projection out into the private plot.
   for(let j=0;j*.42+.13<p.eave;j++){
    const y=j*.42+.13,Y=Math.min(y+.24,p.eave),qW=(j%2===0?.34:.27);
    for(const aa of [0,w-qW])s.quad(k+".front-quoin"+j,"observedFacingCornerBrick",p.frontQuoins,q(aa,y),q(aa+qW,y),q(aa+qW,Y),q(aa,Y),normal);
   }
  }
 }
 // Clip each exact original triangle into piecewise-linear roof runs. The
 // optional breaks change the slope, not the footprint coverage.
 const clip=(poly:readonly XZ[],side:(p:XZ)=>number,sign:number)=>{
  const out:XZ[]=[];
  for(let i=0;i<poly.length;i++){
   const a=poly[i]!,b=poly[(i+1)%poly.length]!,A=sign*side(a),B=sign*side(b);
   if(A>=0)out.push(a);
   if(A*B<0)out.push(at(a,b,A/(A-B)));
  }
  return out;
 };
 for(const [,a,b,c,d,e,f] of tops){
  const vertices:XZ[]=[[a,b],[c,d],[e,f]],edges=[-Infinity,...cuts,Infinity];
  for(let i=1;i<edges.length;i++){
   const lo=edges[i-1]!,hi=edges[i]!;
   let clipped=Number.isFinite(lo)?clip(vertices,v=>distance(v)-lo,1):vertices;
   if(Number.isFinite(hi))clipped=clip(clipped,v=>distance(v)-hi,-1);
   // Partition the original triangles at the actual plane intersections.
   const runs=p.clipGable?[clip(clipped,gableClearance,1),clip(clipped,gableClearance,-1)]:[clipped];
   for(const run of runs)for(let j=2;j<run.length;j++){
    const a=run[0]!,b=run[j-1]!,c=run[j]!;
    // The ridge split also bounds the observed patched sheet on cottages
    // where the two slopes use different coverings.
    const finish=p.roofAcross&&(distance(a)+distance(b)+distance(c)<0)?p.roofAcross:p.roof;
    s.tri(k+".roof","observedPitchedRoof",finish,local(a,h(a)),local(b,h(b)),local(c,h(c)),[0,1,0]);
   }
  }
 }
 if(s.lod!=="far")for(const [i,v] of p.openings.entries()){
  const detailWall=walls[v.wall??p.detailWall??p.front]??fw,da:XZ=[detailWall[2],detailWall[3]],db:XZ=[detailWall[4],detailWall[5]];
  const length=Math.hypot(db[0]-da[0],db[1]-da[1]),du:XZ=[(db[0]-da[0])/length,(db[1]-da[1])/length],dn:XZ=[du[1],-du[0]];
  const q=at(da,db,v.u),label=k+"."+v.kind+i;
  const pnt=(depth:number):XYZ=>local([q[0]+dn[0]*depth,q[1]+dn[1]*depth],v.y);
  const glass=v.kind==="panel"?"shopCharcoal":v.kind==="porch"?"black":v.kind==="door"?"shopWalnut":"glass2";
  const frame=v.frame??p.detailFrame??(id==="1580153544"?"black":"frame");
  if(v.kind==="vent"){
   const face=(depth:number,w:number,h:number,ink:Ink)=>{
    const point=(x:number,y:number):XYZ=>local([q[0]+du[0]*x+dn[0]*depth,q[1]+du[1]*x+dn[1]*depth],v.y+y);
    const edge=(t:number):XYZ=>point(w/2*Math.cos(t),-.15*h+.65*h*Math.sin(t));
    const steps=s.lod==="near"?8:4;
    s.quad(label,"observedArchedVent",ink,point(-w/2,-h/2),point(w/2,-h/2),edge(0),edge(Math.PI),[dn[0],0,dn[1]]);
    for(let i=0;i<steps;i++)s.tri(label,"observedArchedVent",ink,point(0,-.15*h),edge(i*Math.PI/steps),edge((i+1)*Math.PI/steps),[dn[0],0,dn[1]]);
   };
   face(.035,v.w+.08,v.h+.08,frame);face(.04,v.w,v.h,"black");
   continue;
  }
  s.box(label+".trim","observedOpeningTrim",v.kind==="panel"?"shopCharcoal":v.kind==="porch"?p.frontInk:frame,pnt(.014),du,dn,v.w+.08,v.h+.08,.028);
  s.box(label,"observedFacadeInset",glass,pnt(.033),du,dn,v.w,v.h,.017);
  if(v.kind==="panel"){
   s.box(label+".horizontal-divider","observedDarkPanelDivision","zinc",pnt(.044),du,dn,v.w,.032,.011);
   s.box(label+".vertical-divider","observedDarkPanelDivision","zinc",pnt(.044),du,dn,.032,v.h,.011);
  }
  if(s.lod==="near"&&v.kind==="window"){
   const lights=v.lights??(v.w>.96?2:1),center=pnt(.045);
   for(let j=1;j<lights;j++){
    const offset=v.w*(j/lights-.5);
    s.box(label+".mullion","observedOpeningTrim",frame,[center[0]+offset*du[0],center[1],center[2]+offset*du[1]],du,dn,.047,v.h,.022);
   }
  }
 }
 if(s.lod!=="far"&&p.canopy){
  // Visible awning over the actual door; only the outer cover was clear above the fence.
  const pivot=at(a,b,.48),C=(x:number,y:number,d:number):XYZ=>local([pivot[0]+u[0]*x+n[0]*d,pivot[1]+u[1]*x+n[1]*d],y);
  const steps=s.lod==="near"?8:4;
  for(let i=0;i<steps;i++){
   const x=(i/steps-.5)*2.65,X=((i+1)/steps-.5)*2.65;
   const peak=(v:number)=>2.7+.35*(1-(v/1.325)**2);
   s.quad(k+".entry-canopy","observedArchedEntryCover","brownSlateRoof",C(x,peak(x),.008),C(X,peak(X),.008),C(X,peak(X)-.12,.66),C(x,peak(x)-.12,.66),[0,1,0]);
  }
 }
 return true;
}
