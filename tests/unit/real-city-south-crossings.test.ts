import {expect,it} from "vitest";
import {Survey,type LOD,type XZ} from "../../asset-packs/real-cities/construction/observed-model";
import type {GalleryMesh} from "@scenurgy/asset-sdk";
import {archiveDistrict} from "../../asset-packs/real-cities/perm/kondratovo/area/draw";
import {southCrossingOwner} from "../../asset-packs/real-cities/perm/kondratovo/chunks/south-pedestrian-crossings/owners";
import {areaTiles} from "../../asset-packs/real-cities/perm/kondratovo/area/catalog.generated";
import {southCrossingAxisIds,southCrossingCells,southCrossingEvidence,drawSouthCrossings} from "../../asset-packs/real-cities/perm/kondratovo/chunks/south-pedestrian-crossings/index";

it("uses each reviewed archive crossing axis without editing source ground or claiming unobserved crossings",()=>{
 for(const q of southCrossingEvidence){
  const t=areaTiles.find(x=>x.key===q.sourceTile)!;
  const f=t.streets.find(x=>x.kind==="crossing"&&x.id===q.id)!;
  expect(f.lines?.[0]?.map(([x,z])=>[x/100,z/100])).toEqual(q.archiveAxis);
  expect(q.groundSources.every(id=>t.streets.some(r=>r.id===id))).toBe(true);
  expect(t.streets.some(x=>x.id===q.roadPart&&x.kind==="road")).toBe(true);
  expect(southCrossingOwner[q.id]).toBe(q.gameCell);
 }
 expect(southCrossingAxisIds).toEqual(new Set(["13216027","17391250","4939183","13248060"]));
 expect(southCrossingAxisIds.has("9072552")).toBe(false);
 expect(southCrossingCells).toEqual(new Set(["x2-z-4","x3-z-4","x4-z-2","x3-z-2"]));
});
it("requires the real source geometry and one eligible 96m cell per setting",()=>{
 const first=new Survey("near"),next=new Survey("near"),both=new Survey("near");
 expect(drawSouthCrossings(first,areaTiles,"x2-z-4")).toMatchObject({southCrossings:1,southZebraBars:7,southCheckerSquares:15,southCrossingSignPosts:2});
 expect(drawSouthCrossings(next,areaTiles,"x3-z-4")).toMatchObject({southCrossings:1,southZebraBars:11,southCheckerSquares:0,southCrossingSignPosts:2});
 expect(drawSouthCrossings(new Survey("near"),areaTiles,"x4-z-2")).toMatchObject({southCrossings:1,southZebraBars:17,southCrossingSignPosts:2});
 expect(drawSouthCrossings(new Survey("near"),areaTiles,"x3-z-2")).toMatchObject({southCrossings:1,southZebraBars:28,southCrossingSignPosts:1});
 expect(drawSouthCrossings(both,areaTiles)).toMatchObject({southCrossings:4,southZebraBars:63,southCheckerSquares:15,southCrossingSignPosts:7});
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
  if("visualPavementWing" in q)continue;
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
  expect(drawSouthCrossings(s,areaTiles).southZebraBars).toBe(63);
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

type Tri=readonly[XZ,XZ,XZ];
const v=(m:GalleryMesh,i:number):XZ=>[m.positions[3*i]!,m.positions[3*i+2]!];
function triangles(m:GalleryMesh,start=0,count=m.indices.length):Tri[]{
 const a:Tri[]=[];
 for(let i=start;i<start+count;i+=3)a.push([v(m,m.indices[i]!),v(m,m.indices[i+1]!),v(m,m.indices[i+2]!)]);
 return a;
}
function contains(t:Tri,p:XZ){
 // Normalized signed distance in metres lets source centimetre and compiled
 // millimetre positions meet without treating a rounding seam as a 3D gap.
 const orient=([x,n]:XZ,[e,z]:XZ)=>
  ((e-x)*(p[1]-n)-(z-n)*(p[0]-x))/Math.hypot(e-x,z-n);
 const d=[orient(t[0],t[1]),orient(t[1],t[2]),orient(t[2],t[0])];
 return d.every(x=>x>-.003)||d.every(x=>x<.003);
}
const mid=([a,n]:XZ,[b,m]:XZ):XZ=>[(a+b)/2,(n+m)/2];
it("supports both wider markings on immutable road ribbons plus disjoint local pavement",()=>{
 const scope=["13565979","3495707"];
 const source=areaTiles.map(t=>({...t,buildings:[],streets:t.streets.filter(f=>f.kind==="road"&&scope.includes(f.id))}));
 const archivedTriangles=archiveDistrict(source,new Set(),false).meshes.flatMap(m=>triangles(m));
 const d=new Survey("near"),facts=drawSouthCrossings(d,areaTiles);
 const model=d.model();
 const wings=model.meshes.filter(m=>m.part==="realcity.roadWingTarmac");
 expect(wings).toHaveLength(1);
 // Batches are shared by material with other newly reviewed fragments.
 // Keep the support/budget assertion scoped to the two actual apron parts.
 const approved=wings.flatMap(m=>(m.surfaces??[]).filter(s=>s.part==="sadovoe.cross4939183.apron"||s.part==="sadovoe.cross13248060.apron").flatMap(s=>triangles(m,s.firstIndex,s.indexCount)));
 expect(approved.length).toBe(27);
 expect(facts.southObservedPavementWingM2).toBeCloseTo(298.352,2);
 const support=[...archivedTriangles,...approved];
 let checked=0;
 for(const m of model.meshes)for(const s of m.surfaces??[]){
  if(!/^sadovoe\.cross(4939183|13248060)\.zebra\./.test(s.part))continue;
  for(const t of triangles(m,s.firstIndex,s.indexCount)){
   for(const p of [...t,mid(t[0],t[1]),mid(t[1],t[2]),mid(t[2],t[0])]){
    expect(support.some(tr=>contains(tr,p)),s.part+" at "+String(p)).toBe(true);checked++;
   }
  }
 }
 expect(checked).toBeGreaterThan(530);
});
