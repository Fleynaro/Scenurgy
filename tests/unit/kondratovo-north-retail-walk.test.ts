import {describe,expect,it} from "vitest";
import {measure} from "../../apps/client/gallery/catalog";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawEastStreetfront,eastStreetfrontBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/river-west-streetfront";
import {drawNorthRetailWalk,northRetailWalkBounds,northRetailWalkMetrics,northRetailWalkSource} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/river-west-streetfront/north-retail-walk";
import {owner} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-mid-supplement/g6986103190";
import {eastSmallPublicEvidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-mid-archive/observed-east-small-public";

const build=(lod:"near"|"mid"|"far",cell?:string)=>{
 const s=new Survey(lod);drawNorthRetailWalk(s,cell);return s.model({});
};
function house(lod:"near"|"mid"|"far",mode:"panorama"|"archive"){
 const s=new Survey(lod);return s.model(owner.place(s,mode));
}
const roof=(m:ReturnType<typeof house>)=>m.meshes.flatMap(v=>(v.surfaces??[]).filter(r=>r.part.endsWith(".0.roof")).flatMap(r=>
 Array.from(v.indices.subarray(r.firstIndex,r.firstIndex+r.indexCount)).flatMap(i=>Array.from(v.positions.slice(3*i,3*i+3)))));
describe("northern retail passage, original road seam and small envelope",()=>{
 it("joins both older owners on the fixed source road and clipped walk",()=>{
  expect(northRetailWalkSource.streetAxis).toHaveLength(4);
  expect(northRetailWalkSource.streetWidthM).toBe(6.5);
  expect(northRetailWalkSource.arterial).toBe("7874130");
  expect(northRetailWalkSource.parallelWalkId).toBe("1773914");
  expect(northRetailWalkMetrics.westJoinM).toBeGreaterThan(9);
  expect(northRetailWalkMetrics.northJoinM).toBeGreaterThan(20);
  expect(northRetailWalkMetrics.roadM2).toBeCloseTo(473.2373,1);
  expect(northRetailWalkMetrics.roadOverlapM2).toBe(0);
  expect(northRetailWalkMetrics.crossingDeckOverlapM2).toBe(0);
  expect(northRetailWalkMetrics.grassOverlapM2).toBe(0);
  expect(northRetailWalkMetrics.roadGrassOverlapM2).toBe(0);
  expect(northRetailWalkMetrics.walkOverlapM2).toBe(0);
  const c=northRetailWalkSource.sourceLines;
  expect(c["4922057"][0]).toEqual(c["18684388"].at(-1));
  expect(c["4922057"].at(-1)).toEqual(c["18371591"][0]);
 });
 it("shows a real approach in its own cells without stripes or new signs",()=>{
  expect(Object.keys(northRetailWalkBounds).sort()).toEqual(["x10-z11","x11-z11","x11-z12"]);
  const k="x11-z11",b=northRetailWalkBounds[k],all=eastStreetfrontBounds[k]!;
  expect(all[3]).toBeGreaterThanOrEqual(b[3]!);
  expect(build("near","x12-z11").meshes).toHaveLength(0);
  const s=new Survey("near");drawEastStreetfront(s,k);
  const a=s.model({}).meshes.flatMap(m=>m.surfaces??[]).map(r=>r.part);
  expect(a.some(p=>p.includes("northRetailWalk.4922057"))).toBe(true);
  const m=build("near"),r=m.meshes.flatMap(q=>q.surfaces??[]);
  expect(r.some(p=>/stripe|marking|sign/i.test(p.part))).toBe(false);
  expect(measure(m).triangles).toBeLessThan(400);
  console.info("Northern retail ground triangles",measure(m).triangles);
 });
 it("retains the 2m archive cap, enhances only the visible side, and claims no new doors",()=>{
  expect(eastSmallPublicEvidence.retailUtility.id).toBe("6986103190");
  const a=roof(house("near","archive"));
  expect(a).toHaveLength(18);
  expect(a.filter((_,i)=>i%3===1).every(y=>y===2)).toBe(true);
  for(const l of ["near","mid","far"] as const)expect(roof(house(l,"panorama"))).toEqual(a);
  const near=house("near","panorama");
  const parts=near.meshes.flatMap(q=>q.surfaces??[]).map(r=>r.part);
  expect(parts.some(p=>/window|door|blue-join/.test(p))).toBe(false);
 });
});
