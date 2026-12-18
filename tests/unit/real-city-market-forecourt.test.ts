import {expect,it} from "vitest";
import {Survey,type XZ} from "../../asset-packs/real-cities/construction/observed-model";
import {areaTiles} from "../../asset-packs/real-cities/perm/kondratovo/area/catalog.generated";
import {drawMarketForecourt,marketForecourtCell,marketForecourtEvidence,marketForecourtSlots} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/market-forecourt";
function inside([x,n]:XZ,ring:readonly XZ[]){
 let parity=false;
 for(let i=0,j=ring.length-1;i<ring.length;j=i++){
  const [a,b]=ring[i]!,[c,d]=ring[j]!;
  if((b>n)!==(d>n)&&x<(c-a)*(n-b)/(d-b)+a)parity=!parity;
 }
 return parity;
}
const f=areaTiles.find(t=>t.key===marketForecourtEvidence.tile)!
 .streets.find(s=>s.kind==="parking"&&s.id===marketForecourtEvidence.lot)!;
const rings=f.polys![0]!.rings.map(r=>r.map(([e,n]):XZ=>[e/100,n/100]));
const covered=(p:XZ)=>inside(p,rings[0]!)&&rings.slice(1).every(r=>!inside(p,r));
it("keeps the photos' reserve-only virtual poses disjoint and on mapped public asphalt",()=>{
 expect(marketForecourtSlots).toHaveLength(2);
 expect(marketForecourtEvidence.markingViews).toHaveLength(1);
 for(const p of marketForecourtSlots){
  expect(p.access).toBe("reserved-accessible");expect(p.autoPlace).toBe(false);
  const [e,,n]=p.position,angle=p.yawDegrees*Math.PI/180;
  const x=Math.sin(angle),z=Math.cos(angle);
  for(const a of [-1,1])for(const b of [-1,1]){
   const h=p.footprintCheck.lengthM/2,k=p.footprintCheck.widthM/2;
   expect(covered([e+x*h*a+z*k*b,n+z*h*a-x*k*b]),p.id).toBe(true);
  }
 }
 const [a,b]=marketForecourtSlots;
 // Compare possible projection intervals normal to north stall, not merely centre distance.
 const aw=a.yawDegrees*Math.PI/180,bw=b.yawDegrees*Math.PI/180;
 const lateral=Math.abs((b.position[0]-a.position[0])*Math.cos(aw)-(b.position[2]-a.position[2])*Math.sin(aw));
 const extent=(a.footprintCheck.widthM+b.footprintCheck.widthM*Math.cos(aw-bw)+b.footprintCheck.lengthM*Math.sin(Math.abs(aw-bw)))/2;
 expect(lateral).toBeGreaterThan(extent+.25);
});
it("draws the three supported stripes and two symbol groups only in their game cell",()=>{
 expect(drawMarketForecourt(new Survey("near"),areaTiles,"x4-z-2").marketPaintStripes).toBe(0);
 expect(drawMarketForecourt(new Survey("near"),[],marketForecourtCell).marketReservedStencils).toBe(0);
 for(const lod of ["near","mid","far"] as const){
  const s=new Survey(lod);
  expect(drawMarketForecourt(s,areaTiles,marketForecourtCell)).toEqual({marketPaintStripes:3,marketReservedStencils:2,marketVirtualPoses:2});
  let points=0;
  for(const m of s.model().meshes){
   for(let i=0;i<m.positions.length;i+=3){
    expect(covered([m.positions[i]!,m.positions[i+2]!])).toBe(true);
    expect(m.positions[i+1]).toBeCloseTo(.043,5);
    points++;
   }
   expect(m.surfaces?.every(q=>q.partType==="real-cities:parkingPaint")).toBe(true);
  }
  expect(points).toBeGreaterThan(200);
 }
});
