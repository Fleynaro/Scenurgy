import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawKrasavinskayaParkSeam,krasavinskayaParkSeam as p,krasavinskayaWalkLawnBounds} from
 "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/observed-krasavinskaya-walk-lawn";
import {drawSourceBeds,mulyankaOuterCellBounds} from
 "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer/geometry";
const tag="kondratovo.krasavinskaya.park-seam.14785307.1363576";
describe("Krasavinskaya signed park seam",()=>{
 it("joins both rendered receivers via the original shared map node",()=>{
  expect(p.archive.map(a=>[a.id,a.index])).toEqual([["14785307",240],["1363576",167]]);
  expect(p.archive[0]!.enu[1]).toEqual(p.archive[1]!.enu[0]);
  expect(p.existing).toEqual(["6353233","18370938"]);
  expect(p.gapsM).toEqual([0,0]);expect(p.axisM).toBeCloseTo(14.67314,5);
  expect(p.addedM2).toBeGreaterThan(20);expect(p.addedM2).toBeLessThan(20.3);
 });
 it("ships once in each real LOD cell and never in roads-only or a neighbor",()=>{
  for(const l of ["near","mid","far"] as const){
   const d=new Survey(l);drawSourceBeds(d,p.cell);
   const surf=d.model().meshes.flatMap(m=>m.surfaces??[]).filter(s=>s.part===tag);
   expect(surf.reduce((n,r)=>n+r.indexCount/3,0)).toBe(p.triangles.length);
  }
  for(const [cell,roads] of [[p.cell,true],["x11-z13",false]] as const){
   const d=new Survey("near");drawSourceBeds(d,cell,roads);
   expect(d.model().meshes.flatMap(m=>m.surfaces??[]).some(a=>a.part===tag)).toBe(false);
  }
  const b=krasavinskayaWalkLawnBounds[p.cell]!,m=mulyankaOuterCellBounds[p.cell]!;
  expect(m[0]).toBeLessThanOrEqual(b[0]);expect(m[3]).toBeGreaterThanOrEqual(b[3]);
  const d=new Survey("near");drawKrasavinskayaParkSeam(d,p.cell);
  expect(d.model().meshes.some(m=>m.surfaces?.some(a=>a.part===tag))).toBe(true);
 });
});
