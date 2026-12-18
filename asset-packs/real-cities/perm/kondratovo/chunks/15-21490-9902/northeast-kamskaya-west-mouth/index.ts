import type {Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import type {AreaTile,CM} from "../../../area/types";
import {joinedSection,westMouthSource,westMouthSurvey,type Frame} from "./evidence";
export {westMouthSource,westMouthSurvey} from "./evidence";
export const northeastKamskayaWestMouthCells:ReadonlySet<string>=new Set([westMouthSource.cell]);
const up:XYZ=[0,1,0];
const id="kondratovo.ne.kamskayaWestMouth.";
const distance=(a:XZ,b:XZ)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const mix=(a:number,b:number,u:number)=>a+(b-a)*u;
const step=(a:XZ,b:XZ,u:number):XZ=>[mix(a[0],b[0],u),mix(a[1],b[1],u)];
const section=(a:Frame,b:Frame,u:number):Frame=>({
 curb:step(a.curb,b.curb,u),merge:step(a.merge,b.merge,u),walkM:mix(a.walkM,b.walkM,u),
});
/** Subdivide the real sweep without crossing the adjacent through-lane
 * or revising its archived centrelines. Ends remain exact. */
function soften():Frame[]{
 let pts:Frame[]=[...westMouthSurvey];
 for(let j=0;j<2;j++){
  const out=[pts[0]!];
  for(let i=1;i<pts.length;i++)out.push(section(pts[i-1]!,pts[i]!,.25),section(pts[i-1]!,pts[i]!,.75));
  out.push(pts.at(-1)!);pts=out;
 }
 return pts;
}
const p=soften();
type Ring={curb:XZ;merge:XZ;out:XZ;wear:XZ;pave:XZ;bevel:XZ;inner:XZ;top:number;paveY:number;backY:number};
function ring(i:number):Ring{
 const q=p[i]!,a=p[Math.max(0,i-1)]!.curb,b=p[Math.min(i+1,p.length-1)]!.curb,len=distance(a,b)||1;
 const travel=distance(p[0]!.curb,q.curb),hold=Math.min(1,travel/3.2);
 // The old fixed-north section has a transverse axis with no northing
 // component. Ease into the curved normal so the first slabs do not
 // extend behind the exact handoff, even on the outside 2 m of the walk.
 const out:XZ=[mix(-Math.hypot(1,joinedSection.slope),-(b[1]-a[1])/len,hold),(b[0]-a[0])/len*hold];
 const spread=(d:number):XZ=>[q.curb[0]+out[0]*d,q.curb[1]+out[1]*d];
 const t=Math.min(1,travel/6.4);
 // The contact edge deliberately starts at the same four elevations and
 // same west offsets as the already-registered verge ending at 222.90 m.
 return {curb:q.curb,merge:q.merge,out,wear:step(q.curb,q.merge,Math.min(.22,(.235+.035*Math.sin(i*.48))/(distance(q.curb,q.merge)||1))),
  pave:spread(q.walkM),bevel:spread(.027),inner:spread(.150),top:mix(.142,.129,t),
  paveY:mix(.103,.091,t),backY:mix(.062,.056,t)};
}
const rings=p.map((_,i)=>ring(i));
const to=([x,z]:XZ,y:number):XYZ=>[x,y,z];

/** Add just the mouth's visibly swept asphalt/kerb/walk cross-section.
 * The old road stays underneath, including both through approaches.
 * No rail, drain internals, simulated vehicles or editable map routes. */
export function drawNortheastKamskayaWestMouth(s:Survey,cell?:string):number{
 if(cell!==undefined&&!northeastKamskayaWestMouthCells.has(cell))return 0;
 for(let i=1;i<rings.length;i++){
  const a=rings[i-1]!,b=rings[i]!;
  // The wear fringe is faint and narrow. It follows the real curb,
  // with no vertical lips in traffic and no drawn lane markings.
  s.quad(id+"publicAsphalt","publicRoadEdgeBlend","roadWingTarmac",
   to(a.wear,.0305),to(b.wear,.0305),to(b.merge,.029),to(a.merge,.029),up);
  s.quad(id+"wearBand","wornPublicShoulder","roadWearDry",
   to(a.curb,.031),to(b.curb,.031),to(b.wear,.0305),to(a.wear,.0305),up);
  const inward:XYZ=[-b.out[0],0,-b.out[1]],outward:XYZ=[b.out[0],0,b.out[1]];
  s.quad(id+"kerbFace","observedRoadKerb","panelConcrete",
   to(a.curb,.031),to(b.curb,.031),to(b.curb,b.top-(s.lod==="far"?0:.032)),to(a.curb,a.top-(s.lod==="far"?0:.032)),inward);
  if(s.lod!=="far")s.quad(id+"kerbShoulder","observedRoadKerb","panelConcrete",
   to(a.curb,a.top-.032),to(b.curb,b.top-.032),to(b.bevel,b.top),to(a.bevel,a.top),
   [-b.out[0],.70,-b.out[1]]);
  s.quad(id+"kerbCrown","observedRoadKerb","panelConcrete",
   to(s.lod==="far"?a.curb:a.bevel,a.top),to(s.lod==="far"?b.curb:b.bevel,b.top),
   to(b.inner,b.top),to(a.inner,a.top),up);
  s.quad(id+"kerbBack","observedRoadKerb","panelConcrete",
   to(a.inner,a.top),to(b.inner,b.top),to(b.inner,b.paveY),to(a.inner,a.paveY),outward);
  s.quad(id+"walk","observedPublicFootway","pavement",
   to(a.inner,a.paveY),to(b.inner,b.paveY),to(b.pave,b.backY),to(a.pave,a.backY),up);
 }
 return rings.length-1;
}

/** Only the crude north end of the source walk would overlap the authored
 * physical surface and (on the old line) run into the vehicle apron.
 * Retain its exact ID, all earlier vertices and all source/archive geometry.
 * This adaptation is for the rendered Detail tile list only. */
export function westMouthDetailTiles(tiles:readonly AreaTile[]):readonly AreaTile[]{
 const north=Math.round(joinedSection.z*100);
 const has=(line:readonly CM[],x:number,z:number)=>line.some(p=>p[0]===x&&p[1]===z);
 return tiles.map(t=>{
  if(!t.available||t.key!==westMouthSource.archiveSheet)return t;
  return {...t,streets:t.streets.map(f=>{
   if(f.id!==westMouthSource.walk||f.kind!=="walk"||!f.lines)return f;
   const lines=f.lines.map(line=>{
    if(!has(line,23147,22544)||!has(line,21878,24036))return line;
    const high=line.findIndex(p=>p[1]>north);if(high<=0)return line;
    const a=line[high-1]!,b=line[high]!;
    if(a[1]===north)return line.slice(0,high);
    return [...line.slice(0,high),[Math.round(mix(a[0],b[0],(north-a[1])/(b[1]-a[1]))),north] as const];
   });
   return lines.every((l,j)=>l===f.lines![j])?f:{...f,lines};
  })};
 });
}
