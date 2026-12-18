import type {Survey,XYZ,XZ} from "../../../../../construction/observed-model";
import {kamskayaVergeAxis,kamskayaVerges,type Interval,type Verge} from "./observations";
export {kamskayaVerges,kamskayaVergeRoadId} from "./observations";
const prefix="kondratovo.ne.streetVerge";
const roadHalfWidth=3.7,frontDistance=roadHalfWidth+.025,backDistance=frontDistance+.15;
const up=[0,1,0] as const;
const roadLip=.031,curbTop=.142,walkTop=.103,outerWalk=.062,landing=.056;
const axes=kamskayaVergeAxis;
const tileSpan=new Map<string,Interval>([["x2-z1",[96,192]],["x2-z2",[192,288]]]);
export const northeastKamskayaVergeCells:ReadonlySet<string>=new Set(tileSpan.keys());
function clip([[a,b],[c,d]]:readonly [Interval,Interval]):Interval|null{
 const lo=Math.max(a,c),hi=Math.min(b,d);return hi-lo>1e-6?[lo,hi]:null;
}
/** East/west section of the union of original segment capsules. The
 * adjacent segment, or the rounded outside of the joint, can extend
 * farther than the nominal local offset at a bend. Respect that outside
 * envelope, especially at the 4 cm quantized map sheet handoff. */
function sectionAt(z:number,d:number,side:-1|1,h:number):XYZ {
 let bound=-Infinity;
 for(const [x,n] of axes){
  const inset=Math.abs(z-n);
  if(inset<=d)bound=Math.max(bound,side*x+Math.sqrt(d*d-inset*inset));
 }
 for(let i=1;i<axes.length;i++){
  const a=axes[i-1]!,b=axes[i]!,dx=b[0]-a[0],dz=b[1]-a[1];
  if(dz===0)continue;const slope=dx/dz;
  const x=a[0]+(z-a[1])*slope+side*d*Math.hypot(1,slope);
  const t=((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz);
  if(t>=0&&t<=1)bound=Math.max(bound,side*x);
 }
 return [side*bound,h,z];
}
const linear=(a:number,b:number,t:number)=>a+(b-a)*t;
const stations=(s:Interval,extra:readonly number[]=[])=>[...new Set([s[0],s[1],...extra.filter(v=>v>s[0]&&v<s[1]),...axes.flatMap(v=>[v[1]-.45,v[1],v[1]+.45]).filter(v=>v>s[0]&&v<s[1])])].sort((a,b)=>a-b);
const rampRun=.85;
function lowered(s:Verge,z:number):number{
 const [a,b]=s.opening;
 return z>=a&&z<=b?1:Math.max(0,1-Math.min(Math.abs(a-z),Math.abs(z-b))/rampRun);
}
function pavement(s:Verge,d:Survey,range:Interval):void {
 const [gap0,gap1]=s.opening,id=prefix+"."+s.id+".paving",zs=stations(range,[gap0-rampRun,gap0,gap1,gap1+rampRun]);
 // At a crossing the ridged curb is absent and the footway gently meets
 // the archive asphalt. Past the gap the pavement sits behind the curb
 // and blends into the old source walk, preserving its actual trace.
 const p=(z:number,outer:boolean)=>{
  const t=lowered(s,z);
  return sectionAt(z,outer?frontDistance+s.widthM:linear(backDistance,frontDistance,t),s.side,
   outer?outerWalk:linear(walkTop,landing,t));
 };
 for(let i=1;i<zs.length;i++){
  const a=zs[i-1]!,b=zs[i]!;
  d.quad(id,"observedPublicFootway","pavement",p(a,false),p(b,false),p(b,true),p(a,true),up);
 }
}
function curbs(s:Verge,d:Survey,range:Interval):void {
 const [a,b]=s.section,[gap0,gap1]=s.opening;
 for(const whole of [[a,gap0],[gap1,b]] as const){
  if(whole[1]-whole[0]<1e-6)continue;
  const within=clip([whole,range]);if(!within)continue;
  const [lo,hi]=whole,len=hi-lo,stride=d.lod==="near"?1.0:d.lod==="mid"?2.4:30;
  // Segment from the full registered extent independently of the active
  // game cell. Clipping is on world northing, not per-cell wall re-start.
  const pieces=Math.max(1,Math.round(len/stride));const space=d.lod==="near"?.004:0;
  for(let i=0;i<pieces;i++){
   const band=clip([[lo+len*i/pieces+(i?space:0),lo+len*(i+1)/pieces-(i+1<pieces?space:0)],within]);if(!band)continue;
   const zs=stations(band),id=prefix+"."+s.id+".curb";
   const front=(z:number,top:boolean)=>{
    const y=linear(top?curbTop:curbTop-.032,landing,lowered(s,z));
    return sectionAt(z,frontDistance+(top?.027:0),s.side,y);
   };
   const foot=(z:number)=>sectionAt(z,frontDistance,s.side,roadLip);
   const inner=(z:number,top:boolean)=>sectionAt(z,backDistance,s.side,linear(top?curbTop:walkTop,landing,lowered(s,z)));
   const roadward=[-s.side,0,0] as const;
   for(let j=1;j<zs.length;j++){
    const u=zs[j-1]!,v=zs[j]!, fu=front(u,false),fv=front(v,false),tu=front(u,true),tv=front(v,true);
    d.quad(id,"observedRoadKerb","panelConcrete",foot(u),foot(v),fv,fu,roadward);
    d.quad(id,"observedRoadKerb","panelConcrete",fu,fv,tv,tu,[-s.side,.70,0]);
    d.quad(id,"observedRoadKerb","panelConcrete",tu,tv,inner(v,true),inner(u,true),up);
    d.quad(id,"observedRoadKerb","panelConcrete",inner(u,true),inner(v,true),inner(v,false),inner(u,false),[s.side,0,0]);
   }
  }
 }
}
function rail(s:Verge,d:Survey,range:Interval):void {
 for(const [block,[lo,hi]] of s.rail.entries()){
  // The documented rails begin/end well within a cell, so a streamed
  // handoff cannot double-create a shoe or cut a diagonal through a gap.
  if(lo<range[0]||hi>range[1])continue;
  const key=prefix+"."+s.id+".rail"+block,count=Math.ceil((hi-lo)/2.30),ns=Array.from({length:count+1},(_,i)=>linear(lo,hi,i/count));
  const point=(z:number,y:number)=>sectionAt(z,frontDistance+.39,s.side,y);
  const postFoot=.088,postTop=.928,upper=.896,lower=.309;
  // The posts in both frames are pale painted steel, not bare dark zinc.
  const paintedSteel="blankDrum" as const;
  const [x0,,z0]=point(lo,0),[x1,,z1]=point(hi,0),L=Math.hypot(x1-x0,z1-z0),du:XZ=[(x1-x0)/L,(z1-z0)/L],dn:XZ=[du[1],-du[0]];
  for(let i=0;i<ns.length;i++){
   const n=ns[i]!;
   d.box(key+".post"+i,"publicPedestrianBarrier",paintedSteel,point(n,(postTop+postFoot)/2),du,dn,.047,postTop-postFoot,.047);
   if(d.lod==="near")d.box(key+".shoe"+i,"publicPedestrianBarrierShoe",paintedSteel,point(n,.096),du,dn,.108,.023,.099);
   if(i===0)continue;
   const before=ns[i-1]!,after=n,mid=(before+after)*.5;
   // Long runs may turn gently with the archived axis. The bounding rail
   // bars and crossed profiles connect the same two posts in every LOD.
   const pa=point(before,0),pb=point(after,0),pd=Math.hypot(pb[0]-pa[0],pb[2]-pa[2]),
    along:XZ=[(pb[0]-pa[0])/pd,(pb[2]-pa[2])/pd],across:XZ=[along[1],-along[0]];
   const panel=key+".panel"+i;
   for(const h of [lower,upper])d.box(panel,"publicPedestrianBarrier",paintedSteel,
    [(pa[0]+pb[0])*.5,h,mid],along,across,pd,.04,.034);
   const ua=before+.038,ub=after-.038;
   d.rod(panel,"publicPedestrianBarrier",paintedSteel,point(ua,lower+.025),point(ub,upper-.028),.0175,.0175,4);
   d.rod(panel,"publicPedestrianBarrier",paintedSteel,point(ua,upper-.028),point(ub,lower+.025),.0175,.0175,4);
  }
 }
}
/** Adds public pedestrian construction only; no replacement road, live
 * traffic logic, vehicles, access geometry to enclosed premises or photos. */
export function drawNortheastKamskayaVerges(d:Survey,cell?:string):number {
 const span:Interval|undefined=cell===undefined?[96,288]:tileSpan.get(cell);
 if(!span)return 0;let count=0;
 for(const s of kamskayaVerges){
  const v=clip([s.section,span]);if(!v)continue;
  pavement(s,d,v);curbs(s,d,span);rail(s,d,span);count++;
 }
 return count;
}
