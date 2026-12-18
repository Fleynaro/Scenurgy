import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawIndustrialFrontage,industrialFrontageBuildings,industrialFrontageBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/vodoprovodnaya-industrial";
import {industrialFenceEdge,industrialFenceLength,industrialSidewalkLength,industrialSidewalkSeam} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/vodoprovodnaya-industrial/public-edge";

const tags=(q:Survey)=>q.model().meshes.flatMap(m=>(m.surfaces??[]).map(r=>r.part));
const triangles=(q:Survey)=>q.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
describe("archive-led industrial fronts and sidewalk seam",()=>{
 it("uses the three separately placed archive owners, exact heights and original outer bounds at every LOD",()=>{
  expect(industrialFrontageBuildings.map(m=>m.src.id)).toEqual(["1562720919","1562720920","1562720913"]);
  expect(industrialFrontageBuildings.map(m=>m.src.parts[0]!.heightM)).toEqual([6,6,3]);
  for(const p of industrialFrontageBuildings){
   for(const lod of ["near","mid","far"] as const){
    const s=new Survey(lod),hit=p.place(s,p.ownerCell);
    expect(hit?.verifiedFronts).toBe(1);
    expect(hit?.archiveEntrances).toBe(0);
    expect(Object.hasOwn(industrialFrontageBounds,p.ownerCell)).toBe(true);
    for(const mesh of s.model().meshes)for(let k=0;k<mesh.positions.length;k+=3){
     const x=mesh.positions[k]!,y=mesh.positions[k+1]!,z=mesh.positions[k+2]!;
     expect(x).toBeGreaterThanOrEqual(p.ext[0]-.0002);
     expect(x).toBeLessThanOrEqual(p.ext[2]+.0002);
     expect(y).toBeGreaterThanOrEqual(0);
     expect(y).toBeLessThanOrEqual(p.src.parts[0]!.heightM);
     expect(z).toBeGreaterThanOrEqual(p.ext[1]-.0002);
     expect(z).toBeLessThanOrEqual(p.ext[3]+.0002);
    }
    expect(p.place(new Survey(lod),"x7-z1")).toBeUndefined();
   }
  }
 });
 it("keeps procedural materials and measurable installed detail without imposing Near geometry on Far",()=>{
  const n=new Survey("near"),f=new Survey("far"),raw=new Survey("near");
  drawIndustrialFrontage(n);drawIndustrialFrontage(f);drawIndustrialFrontage(raw,undefined,true,false);
  expect(tags(n).some(p=>p.endsWith("1562720919.0.0.w0.0.recessedIndustrialBay"))).toBe(true);
  expect(tags(n).some(p=>p.endsWith(".spine"))).toBe(true);
  expect(tags(f).some(p=>p.endsWith(".spine"))).toBe(false);
  expect(tags(raw).some(p=>p.endsWith(".recessedIndustrialBay"))).toBe(false);
  expect(triangles(n)).toBeGreaterThan(triangles(f));
  expect(triangles(f)).toBeLessThan(80);
 });
 it("emits only the public 1681789 seam and the proven archived fence side for the right cell",()=>{
  expect(industrialSidewalkSeam.id).toBe("1681789");
  expect(industrialSidewalkLength).toBeCloseTo(14.62,1);
  expect(industrialFenceEdge.index).toBe(435);
  expect(industrialFenceLength).toBeCloseTo(90,0);
  const a=new Survey("mid"),b=new Survey("mid");
  drawIndustrialFrontage(a,industrialFenceEdge.cell,false);
  drawIndustrialFrontage(b,"x8-z6",false);
  expect(tags(a).some(t=>t.endsWith(".walk-seam.1681789"))).toBe(true);
  expect(tags(a).every(t=>t.includes(".walk-seam.")||t.includes(".fence435."))).toBe(true);
  expect(tags(b)).toEqual([]);
 });
});