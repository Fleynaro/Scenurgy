import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSadovoeSouthFenceWalk,sadovoeSouthFenceWalkBounds,sadovoeSouthFenceWalkSource as a,sadovoeSouthFenceWalkGeometry as g} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/streets/sadovoe-south-fence-walk";
const tri=(s:Survey)=>s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
describe("the public Sadovoe path on the south exterior of school fence 944",()=>{
 it("continues the source path without replacing the pre-existing east extent",()=>{
  expect(a.path).toBe("10020421");
  expect(a.sourceFence.index).toBe(944);
  expect(g.originalFenceLengthM).toBeGreaterThan(89);
  expect(g.curbLengthM).toBeGreaterThan(26);
  expect(g.eastSeamGapM).toBe(0);
  expect(g.overlapPriorPavedM2).toBe(0);
  expect(g.insideSchoolAreaM2).toBe(0);
  expect(g.trunkFootPavingClearanceM).toBeGreaterThan(.08);
  expect(g.routingChanged).toBe(false);
  expect(g.peopleOrVehicles).toBe(0);
 });
 it("keeps physical closure at Far while scaling visual fidelity",()=>{
  const n=new Survey("near"),m=new Survey("mid"),f=new Survey("far"),o=new Survey("near");
  const x=drawSadovoeSouthFenceWalk(n),y=drawSadovoeSouthFenceWalk(m),z=drawSadovoeSouthFenceWalk(f),k=drawSadovoeSouthFenceWalk(o,undefined,false);
  expect(x.seats).toBe(2);expect(x.plants).toBe(3);
  expect(y.seats).toBe(x.seats);
  expect(z.fenceSections).toBe(x.fenceSections);
  expect(z.seats).toBe(0);expect(k.fenceSections).toBe(0);
  expect(x.surfaceTriangles).toBe(z.surfaceTriangles);
  expect(tri(n)).toBeGreaterThan(tri(m));expect(tri(m)).toBeGreaterThan(tri(f));
  expect(drawSadovoeSouthFenceWalk(new Survey("near"),"x0-z-4").seats).toBe(1);
  expect(drawSadovoeSouthFenceWalk(new Survey("near"),"x1-z-4").seats).toBe(1);
 });
 it("splits paving and leaves only at the two original stream cells",()=>{
  expect(Object.keys(sadovoeSouthFenceWalkBounds).sort()).toEqual(["x0-z-4","x1-z-4"]);
  for(const [cell,data] of Object.entries(g.cells)){
   const [,x,z]=cell.match(/^x(-?\d+)-z(-?\d+)$/)!;
   for(const name of ["walk","leaf"] as const)for(const [a,b] of ((data as Record<string,number[][][]>)[name]??[]).flat()){
    expect(a).toBeGreaterThanOrEqual(+x!*96-.0001);expect(a).toBeLessThanOrEqual(+x!*96+96.0001);
    expect(b).toBeGreaterThanOrEqual(+z!*96-.0001);expect(b).toBeLessThanOrEqual(+z!*96+96.0001);
   }
  }
 });
});