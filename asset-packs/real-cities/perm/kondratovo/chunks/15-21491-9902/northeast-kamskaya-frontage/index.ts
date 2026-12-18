import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import {publicTurnKerbPaths} from "../../northeast-public-edges";
import {kamskayaVergeAxis} from "../northeast-kamskaya-verges/observations";
import {cornerFrontSource,turnRailApprox,westRailInterval,westWalkPins} from "./evidence";
export {cornerFrontSource} from "./evidence";
export const northeastKamskayaFrontageCells:ReadonlySet<string>=new Set([cornerFrontSource.ownerCell]);
const prefix="kondratovo.ne.turnFrontage.";
const up:XYZ=[0,1,0];
const panel="publicPedestrianBarrier",metal:Ink="blankDrum";
const inv=(x:number)=>1/(x||1);
const blend=(a:XZ,b:XZ,t:number):XZ=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
const xz=(x:XZ,y:number):XYZ=>[x[0],y,x[1]];
const d2=(a:XZ,b:XZ)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
function tangent(a:XZ,b:XZ):XZ {
 const f=inv(d2(a,b));return [(b[0]-a[0])*f,(b[1]-a[1])*f];
}
function sample(path:readonly XZ[]):{length:number;at:(d:number)=>XZ}{
 const distances=[0];
 for(let i=1;i<path.length;i++)distances.push(distances[i-1]!+d2(path[i-1]!,path[i]!));
 return {length:distances.at(-1)!,at:(d)=>{
  const j=distances.findIndex(s=>s>=d);
  if(j===0)return path[0]!;
  if(j===-1)return path.at(-1)!;
  return blend(path[j-1]!,path[j]!,(d-distances[j-1]!)*inv(distances[j]!-distances[j-1]!));
 }};
}
/** Compute the ordinary west curb offset from the same existing local
 * alignment. This section intentionally sits entirely within one straight
 * source segment; do not extend the envelope past those controls. */
function westAt(z:number,d:number):XZ {
 const a=kamskayaVergeAxis[1],b=kamskayaVergeAxis[2];
 const slope=(b[0]-a[0])/(b[1]-a[1]);
 return [a[0]+(z-a[1])*slope-d*Math.hypot(slope,1),z];
}
const westKerbClear=3.765,westKerbWidth=.139;
const roadLip=.031,pavingY=.093,edgeY=.057,kerbY=.134;
function westWalk(s:Survey):void {
 const key=prefix+"west",path=westWalkPins;
 const along=tangent(westAt(path[0]![0],westKerbClear),westAt(path.at(-1)![0],westKerbClear)),
       outward:XYZ=[-along[1],0,along[0]],inward:XYZ=[along[1],0,-along[0]];
 for(let i=1;i<path.length;i++){
  const [z0,w0]=path[i-1]!,[z1,w1]=path[i]!,a=westAt(z0,westKerbClear),b=westAt(z1,westKerbClear);
  const c=westAt(z0,westKerbClear+westKerbWidth),d=westAt(z1,westKerbClear+westKerbWidth);
  s.quad(key+".paving","observedPublicFootway","pavement",xz(c,pavingY),xz(d,pavingY),
   xz(westAt(z1,westKerbClear+w1),edgeY),xz(westAt(z0,westKerbClear+w0),edgeY),up);
  // A local road-edge skirt closes the tiny height/gap at the join but
  // has no collision/exported navigation meaning. Keep the curb off-road.
  s.quad(key+".blend","publicRoadEdgeBlend","roadWingTarmac",
   xz(westAt(z0,3.664),roadLip),xz(westAt(z1,3.664),roadLip),xz(b,roadLip),xz(a,roadLip),up);
  const steps=Math.max(1,Math.round((z1-z0)/(s.lod==="near"?1.1:s.lod==="mid"?2.45:40)));
  for(let n=0;n<steps;n++){
   const l=(n+(n===0?0:.003))/steps,r=(n+1-(n===steps-1?0:.003))/steps;
   const aa=blend(a,b,l),bb=blend(a,b,r),cc=blend(c,d,l),dd=blend(c,d,r);
   s.quad(key+".kerb","observedRoadKerb","panelConcrete",xz(aa,roadLip),xz(bb,roadLip),xz(bb,kerbY),xz(aa,kerbY),inward);
   s.quad(key+".kerb","observedRoadKerb","panelConcrete",xz(aa,kerbY),xz(bb,kerbY),xz(dd,kerbY),xz(cc,kerbY),up);
   s.quad(key+".kerb","observedRoadKerb","panelConcrete",xz(cc,kerbY),xz(dd,kerbY),xz(dd,pavingY),xz(cc,pavingY),outward);
  }
 }
}
interface RailFrame {id:string;stations:readonly XZ[]}
function railSpan(path:readonly XZ[],from:number,to:number):readonly XZ[] {
 const arclength=sample(path),m=Math.max(1,Math.ceil((to-from)/2.23));
 return Array.from({length:m+1},(_,i)=>arclength.at(from+(to-from)*i/m));
}
function curvedRails():RailFrame[]{
 const curves=publicTurnKerbPaths();
 return curves.map((path,i)=>{
  const fit=turnRailApprox[i]!;
  // Both registered curb curves follow the same road. Path order changes
  // at the lower turn; offset must remain on the pavement, not the asphalt.
  const pathOut=path.map((q,j):XZ=>{
    const v=tangent(path[Math.max(0,j-1)]!,path[Math.min(path.length-1,j+1)]!);
    // North arc goes east around the higher/green side of the junction;
    // south trace goes east around the lower/property side.
    const flip=i===0?-1:1;
    return [q[0]+flip*v[1]*fit.offset,q[1]-flip*v[0]*fit.offset];
  });
  const a=sample(pathOut);
  return {id:fit.id,stations:railSpan(pathOut,fit.start,a.length-fit.endGap)};
 });
}
const [lo,hi]=westRailInterval;
const field=curvedRails();
field.push({id:"west",stations:railSpan([westAt(lo,westKerbClear+.34),westAt(hi,westKerbClear+.34)],0,d2(westAt(lo,westKerbClear+.34),westAt(hi,westKerbClear+.34)))});
/** Exposes only local geometric constraints for alignment/triangulation tests. */
export const northeastFrontageRails:readonly RailFrame[]=field;
function guard(s:Survey,spec:RailFrame):void{
 const key=prefix+spec.id+".barrier",u=spec.stations;
 // Public light-painted welded panels, supported on pedestrian paving.
 // Far retains a readable thin top rail and posts, not billboard fences.
 const foot=.085,top=.930,bottom=.282,upper=.892;
 const diagonal=(tag:string,a:XZ,b:XZ,y:number,z:number)=>{
  s.rod(tag,panel,metal,xz(blend(a,b,.017),y),xz(blend(a,b,.983),z),.0145,.0145,4);
 };
 for(let i=0;i<u.length;i++){
  const pos=u[i]!,t=tangent(u[Math.max(0,i-1)]!,u[Math.min(u.length-1,i+1)]!),n:XZ=[t[1],-t[0]];
  s.box(key+".post"+i,panel,metal,xz(pos,(foot+top)*.5),t,n,.048,top-foot,.048);
  if(s.lod==="near")s.box(key+".shoe"+i,"publicPedestrianBarrierShoe",metal,xz(pos,.10),t,n,.105,.032,.105);
  if(i===0)continue;
  const a=u[i-1]!,b=pos,v=tangent(a,b),w:XZ=[v[1],-v[0]],m=blend(a,b,.5),l=d2(a,b),part=key+".bay"+i;
  s.box(part,panel,metal,xz(m,upper),v,w,l+.003,.038,.036);
  if(s.lod!=="far"){
   s.box(part,panel,metal,xz(m,bottom),v,w,l+.003,.031,.034);
   diagonal(part,a,b,bottom+.014,upper-.016);
   diagonal(part,a,b,upper-.016,bottom+.014);
  }
 }
}
/** Turn frontage is a separate observed-streetscape owner. It changes no
 * source polygon, property envelope, access, routing or generic material. */
export function drawNortheastKamskayaFrontage(s:Survey,cell?:string):number{
 if(cell!==undefined&&!northeastKamskayaFrontageCells.has(cell))return 0;
 westWalk(s);
 for(const line of field)guard(s,line);
 return field.length;
}
