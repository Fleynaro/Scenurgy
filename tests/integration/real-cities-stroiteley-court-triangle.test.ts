import {describe,expect,it,vi} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSourceBeds,mulyankaOuterCellBounds} from
 "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer/geometry";
import {drawStroiteleyCourtTriangle,stroiteleyCourtTriangle as p} from
 "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/stroiteley-court-triangle";

const tag="kondratovo.stroiteley.court-triangle.18811717.6357703";
describe("Stroiteley surveyed northern courtyard footway",()=>{
 it("binds two real archive records and both original receivers",()=>{
  expect(p.archive.map(x=>[x.id,x.index,x.class])).toEqual([["18811717",237,"10_pedestrian"],["6357703",222,"10_pedestrian"]]);
  expect(p.archive[0]!.enu[1]).toEqual(p.archive[1]!.enu[0]);
  expect(p.existing).toEqual(["18811717","10509435"]);
  expect(Math.max(...p.joinsM)).toBeLessThan(.00001);
  expect(p.axisM).toBeCloseTo(16.95896,5);
  expect(p.addedM2).toBeCloseTo(24.35319,5);
 });
 it("draws the mesh once in each real LOD and nowhere in the global roads-only preview",()=>{
  for(const lod of ["near","mid","far"] as const){
   const s=new Survey(lod),spy=vi.spyOn(s,"tri");
   drawSourceBeds(s,p.cell);
   const patch=spy.mock.calls.filter(t=>t[0]===tag);
   expect(patch).toHaveLength(p.triangles.length);
   for(const a of patch)for(const r of [a[3],a[4],a[5]])expect(r[1]).toBe(.029);
  }
  const s=new Survey("near");drawSourceBeds(s,p.cell,true);
  expect(s.model().meshes.flatMap(m=>m.surfaces??[]).some(a=>a.part===tag)).toBe(false);
  expect(drawStroiteleyCourtTriangle(new Survey("near"),"x10-z13")).toBe(0);
  const a=mulyankaOuterCellBounds[p.cell]!;
  expect(a[0]).toBeLessThanOrEqual(p.bounds[0]!+.001);expect(a[3]).toBeGreaterThanOrEqual(p.bounds[3]!-.001);
 });
});
