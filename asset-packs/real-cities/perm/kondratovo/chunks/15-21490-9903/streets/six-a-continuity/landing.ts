import type {StreetFeature,StreetSurvey,StreetLod} from "../../../../street-surface";
import {Survey,type XZ,type XYZ} from "../../../../../../construction/observed-model";
import derived from "./landing.generated.json";
const mark="karlmarx6a.public.footway.";
type Point3=readonly number[];
const at=(p:Point3):XYZ=>[p[0]!/1000,p[1]!/1000,p[2]!/1000];
export const sourceWalkKeeps=[derived.southKeep,derived.northKeep].map(a=>a.map(([e,n]):XZ=>[e!,n!]));
export const finishedApproach=derived;
/** Deliberately exact to one surveyed feature and one visible public context.
 * It cannot trigger on another source edition or on a differently owned
 * clipped segment of the same path at an archive boundary. */
export const ownsSixAPublicLip=(s:StreetSurvey,f:StreetFeature)=>
 s.tile.z===15&&s.tile.x===21490&&s.tile.y===9903&&s.sourceSha256===derived.sourceSha256&&
 f.kind==="walk"&&f.key===derived.sourceWalk&&s.objects.some(r=>r.kind==="carriageway"&&r.key===derived.sourceDrive);
const lawnEdge=[
 [-16.215,-83.246],[-12.406,-83.246],[-11.137,-82.929],
 [-9.232,-81.342],[-8.597,-80.072],[-8.28,-78.802],
] as const;
const benches=[
 {p:[-21.54,-73.97],id:"north",slats:4,brown:false},
 {p:[-21.92,-78.77],id:"corner",slats:5,brown:true},
] as const;
const bin:XZ=[-21.95,-79.89];
function grounded(coords:XZ){
 return derived.northMouth.triangles.some(([a,b,c])=>{
  if(!a||!b||!c)return false;
  const [e,n]=coords,side=(a:Point3,b:Point3)=>((b[0]!-a[0]!)*(n*1000-a[2]!)-(b[2]!-a[2]!)*(e*1000-a[0]!));
  const v=[side(a,b),side(b,c),side(c,a)];return v.every(x=>x>=0)||v.every(x=>x<=0);
 });
}
function ordinaryBench(d:Survey,q:(typeof benches)[number]){
 const [e,n]=q.p,key=mark+"bench."+q.id,t:XZ=[.064,-.99795],s:XZ=[-.99795,-.064],ground=.081;
 const p=(x:number,y:number,z:number):XYZ=>[e+t[0]*x+s[0]*z,ground+y,n+t[1]*x+s[1]*z];
 const wood=q.brown?"shopWalnut":"baseGray";
 for(const x of [-.67,.67]){
  const k=key+(x>0?".right":".left");
  d.box(k+".foot","benchFoot","seamConcrete",p(x,.041,0),t,s,.21,.082,.46);
  d.box(k+".leg","benchSupport","zinc",p(x,.228,.028),t,s,.074,.35,.068);
  d.box(k+".rear","benchSupport","zinc",p(x,.342,-.194),t,s,.061,.53,.062);
  if(d.lod==="near")d.rod(k+".diagonal","benchBrace","zinc",p(x,.11,-.17),p(x,.348,.13),.014,.014,5);
 }
 for(let i=0;i<q.slats;i++)d.box(key+".seat."+i,"benchSeat",wood,p(0,.449,-.17+(.39/q.slats)*(i+.5)),
  t,s,1.65,.034,(.40/q.slats)-.009);
 for(let i=0;i<(d.lod==="far"?2:3);i++)
  d.box(key+".back."+i,"benchBack",wood,p(0,.57+i*.101,-.211),t,s,1.65,.074,.030);
}
function ordinaryBin(d:Survey){
 const [e,n]=bin,key=mark+"wasteBin",ground=.081,w=.239;
 const P=(u:number,v:number,h:number):XYZ=>[e+u,ground+h,n+v];
 d.box(key+".plinth","binBase","panelConcrete",P(0,0,.046),[1,0],[0,1],.37,.092,.37);
 for(const k of [-1,1]){
  d.quad(key+".sideE"+k,"binSide","sill",P(k*.184,-.184,.075),P(k*.184,.184,.075),P(k*w,w,.66),P(k*w,-w,.66),[k,0,0]);
  d.quad(key+".sideN"+k,"binSide","sill",P(-.184,k*.184,.075),P(.184,k*.184,.075),P(w,k*w,.66),P(-w,k*w,.66),[0,0,k]);
  d.box(key+".rimE"+k,"binRim","seamConcrete",P(k*w,0,.659),[0,1],[1,0],.50,.042,.052);
  d.box(key+".rimN"+k,"binRim","seamConcrete",P(0,k*w,.659),[1,0],[0,1],.50,.042,.052);
 }
 d.box(key+".liner","binInterior","black",P(0,0,.45),[0,1],[1,0],.36,.035,.36);
}
/** Grade the visible connection only. Original road stays the continuous
 * traveled surface between the two lips, and no new crossing is signed or
 * painted. The lower curb follows the existing public lawn edge 1667471. */
export function drawSixAPublicApproach(lod:StreetLod,archedLawn:boolean){
 const d=new Survey(lod);
 for(const [key,m] of [["walk",derived.northMouth],["flushLip",derived.surfaceLips]] as const)
  for(const [a,b,c] of m.triangles)if(a&&b&&c)d.tri(mark+key,key==="walk"?"publicFootway":"publicWalkDriveTransition","roadWingTarmac",at(a),at(b),at(c),[0,1,0]);
 if(archedLawn)for(let i=1;i<lawnEdge.length;i++){
  const a=lawnEdge[i-1]!,b=lawnEdge[i]!,E=b[0]-a[0],N=b[1]-a[1],len=Math.hypot(E,N);
  const P=(t:number,s:number,y:number):XYZ=>[a[0]+E*t-N/len*s,y,a[1]+N*t+E/len*s];
  const k=mark+"islandCurb."+i,r=.059,base=.012,top=.110;
  // Caps and exposed vertical faces only; no invisible downward-facing
  // deck beneath the original turf surface is mistaken for road support.
  d.quad(k,"publicCurb","sill",P(0,-r,top),P(1,-r,top),P(1,r,top),P(0,r,top),[0,1,0]);
  for(const q of [-1,1]){
   const side=q*r;
   d.quad(k,"publicCurb","sill",P(0,side,base),P(1,side,base),P(1,side,top),P(0,side,top),[-q*N,0,q*E]);
  }
 }
 return d.model({sixAWalkingSurfaceM2:derived.northMouth.areaM2,sixAStreetLevelLipsM2:derived.surfaceLips.areaM2});
}
/** Prop bounds/normals are intentionally kept out of the named street
 * surfaces layer. Render as observed furniture only in the owning street
 * builder, while the geometry-only browser category stays terrain. */
export function placeSixAPublicFixtures(d:Survey){
 let props=0;
 for(const b of benches)if(grounded(b.p)){ordinaryBench(d,b);props++;}
 const hasBin=grounded(bin);if(hasBin)ordinaryBin(d);
 return {sixAPublicBenches:props,sixAPublicBin:hasBin?1:0};
}
