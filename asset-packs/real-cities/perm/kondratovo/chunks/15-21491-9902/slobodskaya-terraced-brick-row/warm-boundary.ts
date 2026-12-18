import type {Survey,XYZ,XZ,Ink} from "../../../../../construction/observed-model";
import source from "./warm-boundary.json";
export const slobodskayaWarmBoundary=source;
type Box=readonly [number,number,number,number];
const a=source.axis[0]!,b=source.axis[1]!,L=Math.hypot(b[0]!-a[0]!,b[1]!-a[1]!);
const u:XZ=[(b[0]!-a[0]!)/L,(b[1]!-a[1]!)/L],n:XZ=[u[1],-u[0]];
const pt=(s:number,y:number,d=0):XYZ=>[a[0]!+u[0]*s+n[0]*d,y,a[1]!+u[1]*s+n[1]*d];
const cell=(s:number)=>"x5-z"+Math.floor(pt(s,0)[2]/96);
const root="kondratovo.slobWarmFence.";
const ranges=source.ranges.map(r=>[Number(r[0]),Number(r[1]),r[2]] as const);
const bound:Record<string,Box>={};
function use(key:string,x:number,z:number,r=.21){
 const p=bound[key]??[Infinity,Infinity,-Infinity,-Infinity];
 bound[key]=[Math.min(p[0],x-r),Math.min(p[1],z-r),Math.max(p[2],x+r),Math.max(p[3],z+r)];
}
for(const [a,b] of ranges){
 const k=cell((a+b)*.5);
 for(const d of [a,b]){const [x,,z]=pt(d,0);use(k,x,z);}
}
for(const d of [ranges[0]![0],...ranges.map(r=>r[1])]){const [x,,z]=pt(d,0);use(cell(d),x,z);}
const [x0,z0,x1,z1]=source.publicApron.bounds as [number,number,number,number];
use("x5-z0",x0,z0,.01);use("x5-z0",x1,z1,.01);
export const slobodskayaWarmBoundaryBounds=Object.freeze(bound);

/** The static panels are fully outside the public carriageway. Each whole pane
 * and pier has one cell owner, with bounds including their slight overhangs.
 * Street paving stops at the outer face, without a navigable crossing or access. */
export function drawSlobodskayaWarmBoundary(s:Survey,key?:string){
 let panels=0,pillars=0;
 for(const [i,[a,b,kind]] of ranges.entries()){
  const m=(a+b)*.5,L=b-a;
  if(key&&key!==cell(m))continue;
  const isMasonry=kind==="brick",depth=isMasonry?.18:.121;
  const h=isMasonry?1.54+(i%3)*.016:1.55;
  s.box(root+"plinth"+i,"lowMasonryFoundation","seamConcrete",pt(m,.073),u,n,L,.146,.204);
  s.box(root+"panel"+i,isMasonry?"observedOchreBrickPanel":"opaqueStaticFace",
   isMasonry?"warmBrick":"agedBrownRibbedMetal",pt(m,(.146+h)*.5),u,n,L,h-.146,depth);
  s.box(root+"cap"+i,"weatheredFenceCoping",isMasonry?"warmBand":"shopWalnut",pt(m,h-.02),u,n,L-.022,.061,depth+.025);
  if(isMasonry&&s.lod!=="far"){
   s.box(root+"lowerBand"+i,"terracottaBrickCourse","deepBrick",pt(m,.224,.098),u,n,L-.045,.044,.020);
   s.box(root+"upperCourse"+i,"upperBrickCourse","warmBand",pt(m,h-.16,.101),u,n,L-.045,.053,.019);
  }
  if(!isMasonry&&s.lod==="near"){
   const count=Math.floor(L/.18);
   for(let j=1;j<=count;j++)s.box(root+"rib"+i,"staticFacingSeam","shopWalnut",pt(a+L*j/(count+1),.824,.064),u,n,.014,1.30,.012);
  }
  panels++;
 }
 for(const [i,d] of [ranges[0]![0],...ranges.map(r=>r[1])].entries()){
  if(key&&key!==cell(d))continue;
  const h=1.69+(i%3)*.009;
  s.box(root+"pier"+i,"squareBrickFencePier","goldBrick",pt(d,h*.5),u,n,.297,h,.285);
  s.box(root+"pierCap"+i,"weatheredPierCap","stone",pt(d,h+.032),u,n,.338,.064,.337);
  pillars++;
 }
 if(!key||key==="x5-z0"){
  for(const [tris,t,y,ink] of [[source.publicApron.visiblePaving,"externalPaverApron",.024,"courtyardPaver"],
   [source.publicApron.fadedConcreteLip,"outsideApronLip",.022,"sill"]] as const){
   const pt=(p:readonly number[]):XYZ=>[p[0]!,y,p[1]!];
   for(const [a,b,c] of tris)s.tri(root+t,t,ink,pt(a!),pt(b!),pt(c!),[0,1,0]);
  }
 }
 return {panels,pillars};
}
