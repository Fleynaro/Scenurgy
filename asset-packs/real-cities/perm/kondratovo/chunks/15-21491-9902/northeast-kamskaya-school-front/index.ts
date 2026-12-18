import type {Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import {roadSign} from "../../../../../signs/public-street-signs";
import {publicSpeedLimit} from "../../../../../signs/public-speed-limit";
import {drawObservedAsphaltSpeedTable} from "../../15-21490-9902/northeast-kamskaya-hump";
import decks from "./aprons.json";
import {schoolFront,schoolShoulderAxis,schoolSpeedTable} from "./evidence";

export {schoolFront,schoolShoulderAxis,schoolSpeedTable} from "./evidence";

const id="kondratovo.ne.schoolFront.",up:XYZ=[0,1,0];
const lerp=(a:number,b:number,q:number)=>a+(b-a)*q;
const flat=([e,n]:XZ,y:number):XYZ=>[e,y,n];

/** Take the outside envelope of the immutable two archived road intervals
 * on +E. A bend must not push the curb into the inherited driving ribbon. */
function eastSection(n:number,distance:number,y:number):XYZ{
 let e=-Infinity;
 for(let i=1;i<schoolShoulderAxis.length;i++){
  const a=schoolShoulderAxis[i-1]!,b=schoolShoulderAxis[i]!,
   dx=b[0]-a[0],dz=b[1]-a[1],slope=dx/dz;
  const x=a[0]+slope*(n-a[1])+distance*Math.hypot(1,slope),
   fraction=((x-a[0])*dx+(n-a[1])*dz)/(dx*dx+dz*dz);
  if(fraction>=0&&fraction<=1)e=Math.max(e,x);
  // A rounded continuation covers the bevel cap at the turn's outer side.
  for(const [u,z] of [a,b])if(Math.abs(n-z)<=distance)
   e=Math.max(e,u+Math.sqrt(distance*distance-(n-z)*(n-z)));
 }
 if(!Number.isFinite(e))throw Error("School-front detail beyond original road bounds");
 return [e,y,n];
}

const half=schoolFront.roadWidth/2,curb=half+.048,rear=curb+.14;
const [kerbStart,kerbEnd]=schoolFront.eastKerb;
function streetsideKerb(s:Survey):void {
 const count=Math.ceil((kerbEnd-kerbStart)/(s.lod==="near"?1.80:s.lod==="mid"?3.6:10));
 const rows=new Set([kerbStart,kerbEnd,kerbEnd-.83,68.1,68.57,69.05]);
 for(let i=1;i<count;i++)rows.add(lerp(kerbStart,kerbEnd,i/count));
 const points=[...rows].sort((a,b)=>a-b);
 const kerbHeight=(n:number)=>.028+.094*Math.min(1,(kerbEnd-n)/.83);
 for(let i=1;i<points.length;i++){
  const a=points[i-1]!,b=points[i]!;
  if(b-a<.0001)continue;
  const p=eastSection(a,curb,.027),q=eastSection(b,curb,.027),
   p1=eastSection(a,curb,kerbHeight(a)),q1=eastSection(b,curb,kerbHeight(b)),
   p2=eastSection(a,rear,kerbHeight(a)),q2=eastSection(b,rear,kerbHeight(b));
  s.quad(id+"kerb","observedRoadKerb","panelConcrete",p,q,q1,p1,[-1,0,0]);
  s.quad(id+"kerb","observedRoadKerb","panelConcrete",p1,q1,q2,p2,up);
  // The plants and paving are behind this low shoulder, not at road level
  // inside the curb. Dark apron material does not form a new traffic lane.
  s.quad(id+"roadLip","wornPublicShoulder","roadWearDry",
   eastSection(a,half-.050,.029),eastSection(b,half-.050,.029),q,p,up);
  s.quad(id+"kerbHeel","observedKerbHeel","panelConcrete",p2,q2,
   eastSection(b,rear+.18,.027),eastSection(a,rear+.18,.027),up);
 }
}

const deckY={west:.028,east:.028,parkSouth:.057,parkNorth:.057,lawn:.004} as const;
function drawDecks(s:Survey):void {
 for(const [group,ts] of Object.entries(decks)){
  const key=group as keyof typeof deckY,park=key.startsWith("park"),y=deckY[key];
  const lawn=key==="lawn";
  const component=lawn?"observedPublicVerge":park?"observedPublicPaverLanding":"observedFlaredPublicDrive";
  for(const tri of ts){
   const [a,b,c]=tri as unknown as readonly [XZ,XZ,XZ];
   s.tri(id+key,component,lawn?"roadsideTurf":park?"courtyardPaver":"pavement",flat(a,y),flat(b,y),flat(c,y),up);
  }
 }
}

const [railStart,railEnd]=schoolFront.eastRail;
const spans=Math.ceil((railEnd-railStart)/2.22),grey="blankDrum" as const;
export const schoolFrontRailPins=Array.from({length:spans+1},(_,i)=>lerp(railStart,railEnd,i/spans));
function fence(s:Survey):void {
 const at=(i:number,y:number)=>eastSection(schoolFrontRailPins[i]!,rear+.18,y);
 const base=.055,head=.916,tread=.274,cap=.892,semantic="publicPedestrianBarrier";
 for(let i=0;i<schoolFrontRailPins.length;i++){
  const a=at(Math.max(i-1,0),0),b=at(Math.min(i+1,spans),0),ll=Math.hypot(b[0]-a[0],b[2]-a[2]),
   tangent:XZ=[(b[0]-a[0])/ll,(b[2]-a[2])/ll],out:XZ=[tangent[1],-tangent[0]],tag=id+"rail."+i;
  s.box(tag+".post",semantic,grey,at(i,(base+head)/2),tangent,out,.048,head-base,.047);
  if(s.lod==="near")s.box(tag+".shoe","publicPedestrianBarrierShoe",grey,at(i,.064),tangent,out,.090,.028,.090);
  if(i===0)continue;
  const p=at(i-1,0),q=at(i,0),span=Math.hypot(q[0]-p[0],q[2]-p[2]),
   t:XZ=[(q[0]-p[0])/span,(q[2]-p[2])/span],n:XZ=[t[1],-t[0]],
   mid=(y:number):XYZ=>[(p[0]+q[0])*.5,y,(p[2]+q[2])*.5];
  s.box(tag+".top",semantic,grey,mid(cap),t,n,span,.037,.036);
  if(s.lod==="far")continue;
  s.box(tag+".bottom",semantic,grey,mid(tread),t,n,span,.032,.031);
  const x=(k:number,h:number):XYZ=>[lerp(p[0],q[0],k),h,lerp(p[2],q[2],k)];
  s.rod(tag+".a",semantic,grey,x(.018,tread+.021),x(.982,cap-.021),.012,.012,4);
  s.rod(tag+".b",semantic,grey,x(.018,cap-.021),x(.982,tread+.021),.012,.012,4);
 }
}

/** Two opposing public approaches resolve the long pale line, the short
 * broken approach, and its absence across the checker table. All paint is
 * an appearance only; these runs are south of the earlier surveyed road. */
const solid:[[number,number],[number,number]]=[[20.18,49.30],[75.11,91.74]];
const broken=Array.from({length:12},(_,i)=>[51.36+i*1.468,51.36+i*1.468+.660] as const);
function paint(s:Survey):void {
 function point(n:number,edge:number):XYZ {
  const [a,b]=n>=schoolShoulderAxis[1][1]?schoolShoulderAxis:schoolShoulderAxis.slice(1);
  const x=lerp(a![0],b![0],(n-a![1])/(b![1]-a![1]));
  const offset=lerp(.90,1.05,(n-20.18)/71.56);
  return [x+offset+edge,.035,n];
 }
 for(const [a,b] of [...solid,...broken]){
  s.quad(id+"whiteGuidance","observedRoadPaint","roadPaintHistoricWhite",
   point(a,-.048),point(b,-.048),point(b,.048),point(a,.048),up);
 }
}

/** Public September 2025 frontage within one gameplay cell. The 2023
 * camera confirms the opposing signs, not the newer fence/paving.
 * No generated vehicles, pathways into enclosed school grounds, fake lane
 * links, source roads, building changes, or archive-mode replacements. */
export function drawNortheastKamskayaSchoolFront(s:Survey,cell?:string):number{
 if(cell!==undefined&&cell!==schoolFront.cell)return 0;
 streetsideKerb(s);drawDecks(s);fence(s);paint(s);
 drawObservedAsphaltSpeedTable(s,schoolSpeedTable,.88);
 for(const post of schoolFront.post){
  const [e,n]=post.enu,tag=id+post.id;
  roadSign(s,tag+".board","hump-board",e,n,post.yaw,true,3.02);
  publicSpeedLimit(s,tag+".speed",e,n,post.yaw,2.38,20);
 }
 return spans;
}
