import {describe,expect,it} from "vitest";
import {measure} from "../../apps/client/gallery/catalog";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawEastOriginalFootway,eastOriginalFootwayBounds,eastOriginalFootwayMetrics,eastOriginalFootwaySource} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-east-footway";
import {drawNortheastMulyankaOuter,mulyankaOuterCellBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer";

describe("eastern Mulyanka source footway",()=>{
 it("continues the same verified footway across both source pages, then stops at its original endpoint",()=>{
  const {parts,startAnchor}=eastOriginalFootwaySource;
  expect(parts.map(p=>p.ref.tile)).toEqual(["15/21492/9900","15/21493/9900"]);
  expect(parts.every(p=>p.ref.id==="17901971")).toBe(true);
  expect(parts[0]!.axis[0]).toEqual(startAnchor.sameVertex);
  expect(parts[1]!.axis.at(-1)).toEqual([1558.9289,1667.4789]);
  const m=eastOriginalFootwayMetrics;
  expect(m.seamM).toBeCloseTo(.0397,3);
  expect(m.eastAxisM).toBeCloseTo(68.77,2);
  expect(m.appendedAxisM).toBeGreaterThan(51.5);
  expect(m.appendedAxisM).toBeLessThan(51.8);
  expect(m.contactM).toBeGreaterThan(1.45);
  expect(m.duplicateM2).toBe(0);
 });
 it("streams both cells independently of archive visibility with one pedestrian surface",()=>{
  const tags=[];
  for(const [k,b] of Object.entries(eastOriginalFootwayBounds)){
   const box=mulyankaOuterCellBounds[k]!;
   expect(box[0]).toBeLessThanOrEqual(b[0]!);
   expect(box[1]).toBeLessThanOrEqual(b[1]!);
   expect(box[2]).toBeGreaterThanOrEqual(b[2]!);
   expect(box[3]).toBeGreaterThanOrEqual(b[3]!);
   const s=new Survey("near");drawNortheastMulyankaOuter(s,k,false);
   const geometry=s.model({});
   tags.push(...geometry.meshes.flatMap(m=>m.surfaces??[]).map(r=>r.part).filter(p=>p.includes(".eastOriginalFootway.")));
  }
  expect(Object.keys(eastOriginalFootwayBounds).sort()).toEqual(["x16-z16","x16-z17"]);
  expect(new Set(tags).size).toBe(2);
  for(const lod of ["near","mid","far"] as const){
   const s=new Survey(lod);drawEastOriginalFootway(s);
   const m=measure(s.model({}));
   expect(m.triangles).toBeGreaterThan(12);
   expect(m.triangles).toBeLessThan(80);
  }
 });
});
