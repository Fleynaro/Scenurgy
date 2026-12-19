import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawLowerSlobodskayaSouth,lowerSlobodskayaSouthBounds,lowerSlobodskayaSouthSource as a,lowerSlobodskayaSouthGeometry as g} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/lower-slobodskaya-south";
const tri=(s:Survey)=>s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
describe("photo-supported Slobodskaya frontage before the closed gate",()=>{
 it("leaves roads, adjoining parcels and the north verge unchanged",()=>{
  expect(a.road).toBe("16017385");
  expect(a.connector).toBe("12000278");
  expect(a.boundaries.west.index).toBe(646);
  expect(a.boundaries.east.index).toBe(642);
  expect(a.photos).toHaveLength(4);
  expect(g.visibleLaneReachM).toBe(94);
  expect(g.unchangedAxes).toBe(true);
  expect(g.overlapWithRoadM2).toBe(0);
  expect(g.overlapWithNorthVergeM2).toBe(0);
  expect(g.unobservedAccessAdded).toBe(false);
  expect(g.markingsWithinRoad).toBe(true);
  expect(g.sourceFenceSections).toBeGreaterThan(30);
  expect(g.curbLengthM).toBeGreaterThan(70);
  expect(g.areaM2.turf).toBeGreaterThan(200);
  expect(a.approaches).toHaveLength(8);
 });
 it("refines the northern marker in place without adding a new road or marking bed",()=>{
  expect(a.markers).toEqual([36.9,75.15]);
  expect(a.northMarkerReview.referenceIds).toHaveLength(2);
  expect(a.northMarkerReview.bars).toHaveLength(7);
  expect(a.northMarkerReview.bars[3]!.slice(2,5)).toEqual([.75,.05,1]);
  expect(g.areaM2.bed).toBe(23.643);
  const paint=[...g.cells['x4-z2'].paintA,...g.cells['x4-z2'].paintB];
  const north=paint.filter(t=>t.every(q=>q[1]!>225));
  const south=paint.filter(t=>t.every(q=>q[1]!<225));
  // Clipping and triangulation may split a rectangle into more than two
  // triangles; count the disconnected physical paint bars, not tessellation.
  const islands=(strips:number[][][])=>{
   const remaining=strips.map(t=>new Set(t.map(v=>v.join(','))));let count=0;
   while(remaining.length){
    const group=remaining.pop()!;count++;let changed=true;
    while(changed){changed=false;
     for(let i=remaining.length-1;i>=0;i--)if([...remaining[i]!].some(v=>group.has(v))){
      for(const v of remaining.splice(i,1)[0]!)group.add(v);changed=true;
     }
    }
   }
   return count;
  };
  expect(islands(north)).toBe(7);expect(islands(south)).toBe(4);
  expect(north.flat().every(([e,n])=>e!>462&&e!<471&&n!>239&&n!<244)).toBe(true);
 });
 it("shows photo-supported static trim near without loading it in Far or the overview",()=>{
  const n=new Survey("near"),m=new Survey("mid"),f=new Survey("far"),o=new Survey("near");
  const x=drawLowerSlobodskayaSouth(n),y=drawLowerSlobodskayaSouth(m),z=drawLowerSlobodskayaSouth(f),k=drawLowerSlobodskayaSouth(o,undefined,false);
  expect(x.surfaceTriangles).toBe(z.surfaceTriangles);
  expect(x.curbSections).toBeGreaterThan(60);
  expect(x.shrubs).toBeGreaterThan(3);
  expect(y.shrubs).toBe(x.shrubs);
  expect(z.shrubs).toBe(0);
  expect(y.fenceSections).toBe(x.fenceSections);
  expect(z.fenceSections).toBe(0);
  expect(k.curbSections).toBe(0);
  expect(tri(n)).toBeGreaterThan(tri(m));
  expect(tri(m)).toBeGreaterThan(tri(f));
 });
 it("keeps all survey surface triangles in their own 96m cell",()=>{
  for(const [cell,data] of Object.entries(g.cells)){
   expect(Object.hasOwn(lowerSlobodskayaSouthBounds,cell)).toBe(true);
   const [,x,z]=cell.match(/^x(-?\d+)-z(-?\d+)$/)!;
   for(const name of ["turf","concrete","paving","asphalt","bed","paintA","paintB"] as const){
    const t=(data as Partial<Record<string,number[][][]>>)[name]??[];
    for(const [a,b] of t.flat()){
     expect(a).toBeGreaterThanOrEqual(+x!*96-.0001);expect(a).toBeLessThanOrEqual(+x!*96+96.0001);
     expect(b).toBeGreaterThanOrEqual(+z!*96-.0001);expect(b).toBeLessThanOrEqual(+z!*96+96.0001);
    }
   }
  }
 });
});