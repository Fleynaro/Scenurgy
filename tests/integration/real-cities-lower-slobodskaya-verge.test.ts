import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawLowerSlobodskayaVerge,lowerSlobodskayaVergeBounds,lowerSlobodskayaVergeGeometry as g,lowerSlobodskayaVergeSource as a} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/lower-slobodskaya-verge";
const tri=(s:Survey)=>s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
const surfaces=(s:Survey)=>s.model().meshes.flatMap(m=>(m.surfaces??[]).map(r=>r.part));
describe("north-side Slobodskaya curb and worn environment, not new road routing",()=>{
 it("uses only the north photographed reach, excludes existing asphalt and retains the original named axis",()=>{
  expect(a.road).toBe("16017385");
  expect(a.gate).toBe("633");
  expect(a.rangeFromGateM).toEqual([1.15,52.1]);
  expect(g.noNewCarriageway).toBe(true);
  expect(g.asphaltOverlapM2).toBe(0);
  expect(g.allPatchesWithinRoad).toBe(true);
  expect(g.areaM2.soil).toBeGreaterThan(90);
  expect(g.areaM2.turf).toBeGreaterThan(35);
  expect(g.areaM2.patch).toBeLessThan(85);
  expect(a.curb.side).toBe("west");
  expect(g.curbMadeLengthM).toBeGreaterThan(12);
 });
 it("applies road wear and both subtle shoulder classes at every LOD, detailed plants only close",()=>{
  const n=new Survey("near"),m=new Survey("mid"),f=new Survey("far"),o=new Survey("near");
  const x=drawLowerSlobodskayaVerge(n),y=drawLowerSlobodskayaVerge(m),z=drawLowerSlobodskayaVerge(f),k=drawLowerSlobodskayaVerge(o,undefined,false);
  expect(x.surfaceTriangles).toBe(z.surfaceTriangles);
  expect(x.tuftCount).toBeGreaterThan(40);
  expect(y.tuftCount).toBeLessThan(x.tuftCount);
  expect(z.tuftCount).toBe(0);
  expect(k.curbSections).toBe(0);
  expect(x.curbSections).toBeGreaterThanOrEqual(10);
  expect(tri(n)).toBeGreaterThan(tri(m));
  expect(tri(m)).toBeGreaterThan(tri(f));
  expect(surfaces(o).every(x=>!x.includes(".curb.")&&!x.endsWith(".grass"))).toBe(true);
 });
 it("separates all surface triangles by cell",()=>{
  for(const [cell,data] of Object.entries(g.cells)){
   expect(Object.hasOwn(lowerSlobodskayaVergeBounds,cell)).toBe(true);
   const [,x,z]=cell.match(/^x(-?\d+)-z(-?\d+)$/)!;
   for(const rows of [data.soil,data.turf,data.patch])for(const [a,b] of rows.flat()){
    expect(a).toBeGreaterThanOrEqual(+x!*96-.0001);expect(a).toBeLessThanOrEqual(+x!*96+96.0001);
    expect(b).toBeGreaterThanOrEqual(+z!*96-.0001);expect(b).toBeLessThanOrEqual(+z!*96+96.0001);
   }
  }
 });
});