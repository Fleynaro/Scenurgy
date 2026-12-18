import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import type {AreaTile} from "../../../area/types";
import data from "./surfaces.generated.json";
import source from "./evidence.json";
import {drawSadovoeRetailWestBank} from "../sadovoe-retail-west-bank";

export const eastRingCrossingId=source.crossing;
export const eastRingCrossingCells:ReadonlySet<string>=new Set([source.south.owner,source.north.owner]);
export const eastRingCrossingEvidence=source;
const stem="sadovoe.east9072552.";
const v=(p:readonly number[]):XZ=>[p[0]!,p[1]!];
const [a,b]=source.archiveSegment.map(v) as [XZ,XZ];
const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
const travel:XZ=[dx/length,dz/length];
// Preserve the renderer's real road width, translated perpendicularly from
// the source reference line. E is the query axis, not the normal direction.
const roadEdge=(e:number,side:number)=>a[1]+(e-a[0])*dz/dx+side*3.25/travel[0];
const roadY=.025,walkY=.052;
/** Limit kerb bodies to visible finite runs. Joint texture is real geometry
 * only near; the shared top, deck contact and approach clearance survive
 * in Mid and Far without creating any physics obstruction. */
function border(d:Survey,id:string,points:readonly XZ[],kind:"street"|"walk"){
  let total=0;
  for(let i=1;i<points.length;i++){
    const a=points[i-1]!,b=points[i]!,x=b[0]-a[0],z=b[1]-a[1],len=Math.hypot(x,z);
    if(len<.001)continue;
    const t:XZ=[x/len,z/len],o:XZ=[-t[1],t[0]],base=kind==="walk"?walkY-.025:roadY-.027;
    const top=kind==="walk"?.110:.143;
    d.box(stem+id+"."+i,"publicCurb","sill",[(a[0]+b[0])/2,(base+top)/2,(a[1]+b[1])/2],
      t,o,len+.009,top-base,kind==="walk"?.095:.123);
    if(d.lod==="near")for(let j=1,segments=Math.max(1,Math.round(len/.92));j<segments;j++){
      const e=a[0]+x*j/segments,n=a[1]+z*j/segments;
      const at=(u:number,k:number):XYZ=>[e+t[0]*u+o[0]*k,top+.001,n+t[1]*u+o[1]*k];
      d.quad(stem+id+".joint"+i+"."+j,"curbJoint","seamConcrete",at(-.006,-.043),at(.006,-.043),at(.006,.043),at(-.006,.043),[0,1,0]);
    }
    total+=len;
  }
  return total;
}

function patch(d:Survey,key:"leftCurb"|"rightCurb"|"landing"){
  // Outward ENU ground wing is only where the actual road/park/walk
  // inventory has no triangle. The landing tapers through the 27 mm
  // horizontal presentation-height difference, not a fictional high step.
  const at=(p:readonly number[]):XYZ=>{
    const e=p[0]!/1000,n=p[1]!/1000;
    const h=key==="landing"?roadY+(walkY-roadY)*Math.min(1,Math.max(0,
      (roadEdge(e,-1)-n)/.50)):roadY;
    return [e,h,n];
  };
  for(const [a,b,c] of data[key].triangles)
    d.tri(stem+"patch."+key,key==="landing"?"publicWalkingLip":"publicPavedApproach","roadWingTarmac",
      at(a!),at(b!),at(c!),[0,1,0]);
  return data[key].areaM2;
}

/** One unchanged real road, both original pedestrian traces, no invented
 * lane and no building entry. A complete detail scene can call once without
 * cell; streaming calls it with the requested physical game cell. */
export function drawEastRingCrossing(d:Survey,tiles:readonly AreaTile[],cell?:string){
  const tally={eastRingWhiteBands:0,eastRingYellowTraces:0,eastRingPavedMarginM2:0,eastRingPavedLandingM2:0,eastRingCurbM:0};
  if(cell&&!eastRingCrossingCells.has(cell))return tally;
  const tile=tiles.find(t=>t.available&&t.key===source.tile);
  const has=(id:string,k:string)=>tile?.streets.some(f=>f.id===id&&f.kind===k)??false;
  if(!has(source.road,"road")||!has(source.crossing,"crossing"))return tally;
  const s=source.south,n=source.north;
  if((!cell||cell===n.owner)&&has(n.walk,"walk")){
    // This side remains an unpaved approach; a real unbroken concrete
    // kerb is recorded on the street edge. No ADA landing is inferred.
    tally.eastRingCurbM+=border(d,"northStreet",n.curbSpan.map(e=>[e,roadEdge(e,1)] as XZ),"street");
  }
  if((!cell||cell===s.owner)&&has(s.walk,"walk")){
    tally.eastRingPavedMarginM2=patch(d,"leftCurb")+patch(d,"rightCurb");
    tally.eastRingPavedLandingM2=patch(d,"landing");
    tally.eastRingCurbM+=border(d,"leftStreet",s.leftCurb.map(v),"street")+border(d,"rightStreet",s.rightCurb.map(v),"street");
    const a=v(s.walkStart),b=v(s.walkTail),dx=b[0]-a[0],dz=b[1]-a[1],m=Math.hypot(dx,dz);
    const edge=(distance:number,side:number):XZ=>[a[0]+distance*dx/m-side*.85*dz/m,
      a[1]+distance*dz/m+side*.85*dx/m];
    for(const side of [-1,1])tally.eastRingCurbM+=border(d,"southWalk."+side,[edge(.34,side),edge(s.seenSouthOfRoadUntil,side)],"walk");
    const groups=new Set<string>();
    for(const p of data.paint){
      groups.add(p.id.substring(0,p.id.lastIndexOf(".")));
      const at=(q:readonly number[]):XYZ=>[q[0]!/1000,.045,q[1]!/1000];
      for(const [a,b,c] of p.triangles)d.tri(stem+p.id,"publicCrossingPaint",p.ink as Ink,at(a!),at(b!),at(c!),[0,1,0]);
    }
    tally.eastRingWhiteBands=[...groups].filter(s=>s.startsWith("zebra.")).length;
    tally.eastRingYellowTraces=groups.size-tally.eastRingWhiteBands;
  }
  return tally;
}
/** Full/detail wrapper; the surveyed crossing itself stays independently
 * testable and its streamed footprint does not change. */
export function drawEastRingCrossingWithWestBank(d:Survey,tiles:readonly AreaTile[],cell?:string){
 const proof=drawEastRingCrossing(d,tiles,cell);
 const tile=tiles.find(t=>t.available&&t.key===source.tile);
 if((!cell||cell===source.north.owner)&&
    ["13683564","1264862"].every(id=>tile?.streets.some(f=>f.id===id&&f.kind==="walk")))
  drawSadovoeRetailWestBank(d,cell);
 return proof;
}
