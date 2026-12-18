import {describe,expect,it} from "vitest";
import {measure} from "../../apps/client/gallery/catalog";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSourceBeds,mulyankaFirstBlockCellBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-first-block/geometry";
import {block6982546500} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-first-block/house-6982546500";
import {drawEasternPocketPark,easternPocketBounds,easternPocketMetrics,easternPocketBenchFootpoints,easternPocketShrubFootpoints} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-first-block/eastern-park";

function building(lod:"near"|"mid"|"far",detail=true,base=lod){
 const s=new Survey(lod,base);
 expect(block6982546500(s,"x12-z13",detail)).toBe(true);
 return s.model({});
}
const roof=(m:ReturnType<typeof building>)=>m.meshes.flatMap(v=>(v.surfaces??[]).filter(r=>r.part.endsWith(".roof")).flatMap(r=>
 Array.from(v.indices.subarray(r.firstIndex,r.firstIndex+r.indexCount)).flatMap(i=>Array.from(v.positions.slice(3*i,3*i+3)))));
const park=(lod:"near"|"mid"|"far",cell?:string,base=lod)=>{
 const s=new Survey(lod,base);
 drawEasternPocketPark(s,cell);
 return s.model({});
};
describe("eastern Nifantova pocket park and surveyed utility shell",()=>{
 it("keeps the existing walk, source beds and block positions without a claimed route through the gate",()=>{
  expect(easternPocketMetrics.preservedTurfM2).toBeCloseTo(200.146,2);
  expect(easternPocketMetrics.publishedTurfM2).toBe(0);
  expect(easternPocketMetrics.walkOverlapM2).toBe(0);
  expect(easternPocketMetrics.buildingOverlapM2).toBe(0);
  expect(easternPocketBenchFootpoints).toHaveLength(3);
  expect(easternPocketShrubFootpoints).toHaveLength(6);
  expect(easternPocketBenchFootpoints.every(p=>p.shiftM<=.75&&p.walkClearanceM>=.045)).toBe(true);
 });
 it("shows three real representations and registers the pocket park in its original game cell",()=>{
  const tag="x13-z12",b=easternPocketBounds[tag];
  const whole=mulyankaFirstBlockCellBounds[tag]!;
  expect(Object.keys(easternPocketBounds)).toEqual([tag]);
  expect(whole[0]).toBeLessThanOrEqual(b[0]!);
  expect(whole[1]).toBeLessThanOrEqual(b[1]!);
  expect(whole[2]).toBeGreaterThanOrEqual(b[2]!);
  expect(whole[3]).toBeGreaterThanOrEqual(b[3]!);
  const a=measure(park("near")).triangles,mid=measure(park("mid")).triangles,far=measure(park("far")).triangles;
  const full=measure(park("near",undefined,"far")).triangles;
  console.info("Pocket park Near/Mid/Far/full triangles",a,mid,far,full);
  expect(a).toBeGreaterThan(mid);expect(mid).toBeGreaterThan(far);expect(full).toBe(far);
  expect(park("near","x12-z13").meshes).toHaveLength(0);
  const s=new Survey("near");drawSourceBeds(s,tag);
  expect(s.model({}).meshes.some(m=>m.surfaces?.some(v=>v.part.includes("parkBench")))).toBe(true);
 });
 it("matches the utility's immutable source roof at all LODs, without invented windows",()=>{
  const t=roof(building("near",false));
  expect(t).toHaveLength(18);
  for(const lod of ["near","mid","far"] as const)expect(roof(building(lod))).toEqual(t);
  const near=building("near");
  expect(near.meshes.flatMap(o=>o.surfaces??[]).some(a=>/door|window/i.test(a.part))).toBe(false);
  expect(measure(near).triangles).toBeGreaterThan(measure(building("far")).triangles);
 });
});
