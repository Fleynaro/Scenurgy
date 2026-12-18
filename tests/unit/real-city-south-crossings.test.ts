import {expect,it} from "vitest";
import {Survey,type LOD,type XZ} from "../../asset-packs/real-cities/construction/observed-model";
import {areaTiles} from "../../asset-packs/real-cities/perm/kondratovo/area/catalog.generated";
import {southCrossingAxisIds,southCrossingCells,southCrossingEvidence,drawSouthCrossings} from "../../asset-packs/real-cities/perm/kondratovo/chunks/south-pedestrian-crossings/index";

it("uses each of the two measured archive crossing axes without editing source ground or claiming unobserved crossings",()=>{
 for(const q of southCrossingEvidence){
  const t=areaTiles.find(x=>x.key===q.sourceTile)!;
  const f=t.streets.find(x=>x.kind==="crossing"&&x.id===q.id)!;
  expect(f.lines?.[0]?.map(([x,z])=>[x/100,z/100])).toEqual(q.archiveAxis);
  expect(q.groundSources.every(id=>t.streets.some(r=>r.id===id))).toBe(true);
  expect(t.streets.some(x=>x.id===q.roadPart)).toBe(true);
 }
 expect([...southCrossingAxisIds]).toEqual(["13216027","17391250"]);
 expect(southCrossingAxisIds.has("9072552")).toBe(false);
 expect([...southCrossingCells]).toEqual(["x2-z-4","x3-z-4"]);
});
it("requires the real source geometry and one eligible 96m cell per setting",()=>{
 const first=new Survey("near"),next=new Survey("near"),both=new Survey("near");
 expect(drawSouthCrossings(first,areaTiles,"x2-z-4")).toMatchObject({southCrossings:1,southZebraBars:7,southCheckerSquares:15,southCrossingSignPosts:2});
 expect(drawSouthCrossings(next,areaTiles,"x3-z-4")).toMatchObject({southCrossings:1,southZebraBars:11,southCheckerSquares:0,southCrossingSignPosts:2});
 expect(drawSouthCrossings(both,areaTiles)).toMatchObject({southCrossings:2,southZebraBars:18,southCheckerSquares:15,southCrossingSignPosts:4});
 const other=areaTiles.map(t=>({...t,streets:t.streets.filter(f=>!southCrossingAxisIds.has(f.id))}));
 expect(drawSouthCrossings(new Survey("near"),other).southCrossings).toBe(0);
 expect(drawSouthCrossings(new Survey("near"),areaTiles,"x1-z-4").southCrossings).toBe(0);
});
function toSegment(p:XZ,a:XZ,b:XZ){
 const dx=b[0]-a[0],dz=b[1]-a[1],px=p[0]-a[0],pz=p[1]-a[1],t=Math.max(0,Math.min(1,(px*dx+pz*dz)/(dx*dx+dz*dz||1)));
 return Math.hypot(px-t*dx,pz-t*dz);
}
it("keeps every paint vertex in the registered 6.5m carriageway, not in a footway or lawn",()=>{
 for(const q of southCrossingEvidence){
  const s=new Survey("near");drawSouthCrossings(s,areaTiles,q.gameCell);
  const roads=areaTiles.flatMap(x=>x.streets).filter(x=>x.kind==="road"&&x.cls==="7"&&x.id===q.roadPart).flatMap(x=>x.lines??[]);
  let checked=0;
  for(const m of s.model().meshes)for(const t of m.surfaces??[]){
   if(!/\.(zebra|checker)\./.test(t.part))continue;
   for(const i of m.indices.slice(t.firstIndex,t.firstIndex+t.indexCount)){
    const point:XZ=[m.positions[i*3]!,m.positions[i*3+2]!];
    const d=Math.min(...roads.flatMap(line=>line.slice(0,-1).map(([x,z],i)=>{
     const [e,n]=line[i+1]!;return toSegment(point,[x/100,z/100],[e/100,n/100]);
    })));
    expect(d).toBeLessThan(3.24);
    expect(m.positions[i*3+1]).toBeGreaterThan(.025);
    checked++;
   }
  }
  expect(checked).toBeGreaterThan(50);
 }
});
it("preserves every stripe in each LOD, but simple signs and curbs drop fine geometry",()=>{
 const totals:Record<LOD,number>={near:0,mid:0,far:0};
 for(const lod of ["near","mid","far"] as const){
  const s=new Survey(lod);
  expect(drawSouthCrossings(s,areaTiles).southZebraBars).toBe(18);
  for(const m of s.model().meshes){
   expect(m.positions.every(Number.isFinite)).toBe(true);
   expect(m.indices.every(i=>i<m.positions.length/3)).toBe(true);
   expect(m.surfaces?.reduce((sum,t)=>sum+t.indexCount,0)).toBe(m.indices.length);
   totals[lod]+=m.indices.length/3;
  }
 }
 expect(totals.near).toBeGreaterThan(totals.mid);
 expect(totals.mid).toBeGreaterThan(totals.far);
});
