import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {northPhotoFieldMetrics as m,northPhotoFieldEvidence as e,northPhotoFieldBounds as bounds,drawNorthPhotoFieldGround as draw}
 from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-photo-field-edge";
import {northCorridorSource,drawNorthCorridorHouses}
 from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-boundary-extension";
import {mulyankaOuterCellBounds,drawNortheastMulyankaOuter}
 from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer";

describe("north field-edge photographs",()=>{
 it("uses the original public-road vertices and leaves the pavement/house surfaces uncovered",()=>{
  expect(northCorridorSource.roads[e.sourceRoad as keyof typeof northCorridorSource.roads].vertices).toContainEqual(e.start);
  expect(northCorridorSource.roads[e.sourceRoad as keyof typeof northCorridorSource.roads].vertices).toContainEqual(e.stop);
  expect(m.axisSpanM).toBeCloseTo(102.4992);
  expect(m.publicSurfaceOverlapM2).toBe(0);
  expect(m.nearestShrubClearanceM).toBeGreaterThan(.9);
  expect(m.gravelM2).toBeGreaterThan(100);
  expect(m.greenM2).toBeGreaterThan(230);
  expect(Object.keys(bounds)).toHaveLength(4);
  for(const [cell,b] of Object.entries(bounds)){
   const shared=mulyankaOuterCellBounds[cell]!;
   for(const i of [0,1])expect(shared[i]!).toBeLessThanOrEqual(b[i]!);
   for(const i of [2,3])expect(shared[i]!).toBeGreaterThanOrEqual(b[i]!);
  }
  const s=new Survey("near");draw(s);
  const tags=s.model({}).meshes.flatMap(mesh=>mesh.surfaces??[]).map(r=>r.part);
  expect(tags.some(x=>x.includes(".photoFieldEdge.gravel."))).toBe(true);
  expect(tags.some(x=>x.includes(".photoFieldEdge.shrubs."))).toBe(true);
  expect(tags.some(x=>/private|pipe|wire|sign|pole/i.test(x))).toBe(false);
  const filtered=new Survey("mid");drawNortheastMulyankaOuter(filtered,"x11-z18",false);
  expect(filtered.model({}).meshes.flatMap(mesh=>mesh.surfaces??[]).some(r=>r.part.includes(".photoFieldEdge.gravel."))).toBe(true);
 });
 it("keeps the original 6m top and four unchanged plan vertices; only one gable is photo-colored",()=>{
  const part=northCorridorSource.build["6457485892"][0]!;
  expect(part.height).toBe(6);
  for(const lod of ["near","mid","far"] as const){
   const s=new Survey(lod);drawNorthCorridorHouses(s);
   const v=s.model({}).meshes.flatMap(mesh=>(mesh.surfaces??[]).filter(r=>r.part.includes(".6457485892.")).map(r=>({mesh,r})));
   const points=v.flatMap(({mesh,r})=>Array.from(mesh.indices.subarray(r.firstIndex,r.firstIndex+r.indexCount),i=>
    [mesh.positions[i*3]!,mesh.positions[i*3+1]!,mesh.positions[i*3+2]!]));
   expect(Math.max(...points.map(p=>p[1]!))).toBeCloseTo(6);
   for(const a of part.rings[0]!.slice(0,-1)){
    expect(points.some(p=>Math.hypot(p[0]!-a[0]!,p[2]!-a[1]!)<.001)).toBe(true);
   }
   expect(v.filter(q=>q.r.part.endsWith(".frontGable"))).toHaveLength(1);
   expect(v.filter(q=>q.r.part.endsWith(".unseenGable"))).toHaveLength(1);
   expect(v.some(q=>q.r.part.endsWith(".atticOpening"))).toBe(true);
   expect(v.filter(q=>q.r.part.includes(".wall.")).every(q=>q.mesh.material==="real-cities:baseGray")).toBe(true);
  }
 });
});
