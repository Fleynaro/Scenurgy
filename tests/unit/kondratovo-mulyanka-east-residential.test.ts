import {describe,expect,it} from "vitest";
import {measure} from "../../apps/client/gallery/catalog";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawEastResidentialHouses,drawEastResidentialGround,eastResidentialSource,eastResidentialOwners,eastResidentialMetrics,eastResidentialCards,eastResidentialBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/northeast-mulyanka-east-residential";
import {drawNortheastMulyankaOuter,mulyankaOuterCellBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer";
const srf=(s:Survey)=>s.model({}).meshes.flatMap(m=>m.surfaces??[]).map(r=>r.part);

describe("east Mulyanka mixed archive and observed block",()=>{
 it("keeps all complete source footprints, exact archived heights and true junctions",()=>{
  expect(eastResidentialCards).toHaveLength(5);
  expect(eastResidentialMetrics.groups).toBe(5);
  expect(eastResidentialMetrics.junctions).toBe(5);
  expect(eastResidentialMetrics.archiveOverlapM2).toBe(0);
  expect(eastResidentialMetrics.hiddenSeamM).toBeGreaterThan(9.5);
  expect(eastResidentialSource.building["105902519"].height).toBe(30);
  expect(eastResidentialSource.building["105882374"].height).toBe(48);
  for(const [id,q] of Object.entries(eastResidentialOwners)){
   const raw=eastResidentialSource.building[id as keyof typeof eastResidentialOwners];
   expect(Math.min(...raw.rings[0]!.map(p=>p[0]!))).toBeCloseTo(q.bounds[0]!,4);
   expect(Math.max(...q.roof.flat().map(p=>p[1]!))).toBeCloseTo(q.bounds[3]!,4);
  }
  expect(eastResidentialMetrics.roadM2).toBeGreaterThan(1600);
  expect(eastResidentialMetrics.walkM2).toBeGreaterThan(450);
  expect(eastResidentialMetrics.greenM2).toBeGreaterThan(4500);
 });
 it("keeps actually reviewed owners but not archive-only ones when the toggle is off",()=>{
  const visible=new Survey("near");expect(drawEastResidentialHouses(visible)).toBe(5);
  expect(srf(visible).some(t=>t.includes(".105902519.wall.0.36"))).toBe(false);
  expect(srf(visible).some(t=>t.includes(".105882374.wall.0.10"))).toBe(true);
  for(const m of visible.model({}).meshes)for(const r of m.surfaces??[])
   if(r.part.includes(".105882374.wall.0.10"))for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i++)
    expect(m.positions[m.indices[i]!*3+1]!).toBeGreaterThanOrEqual(30);
  const observed=new Survey("near");expect(drawEastResidentialHouses(observed,undefined,false)).toBe(2);
  const tags=srf(observed);
  expect(tags.some(t=>t.includes(".105902519.")&&t.includes(".observed.schematicLoggia."))).toBe(true);
  expect(tags.some(t=>t.includes(".105882374.")&&t.includes(".observed.schematicLoggia."))).toBe(true);
  expect(tags.some(t=>t.includes(".3187303217."))).toBe(false);
  expect(tags.some(t=>t.includes("Entrance"))).toBe(false);
 });
 it("streams both sides of the 96 m cell boundaries and decimates only detail",()=>{
  for(const [k,b] of Object.entries(eastResidentialBounds)){
   const outer=mulyankaOuterCellBounds[k]!;
   expect(outer[0]).toBeLessThanOrEqual(b[0]!);expect(outer[2]).toBeGreaterThanOrEqual(b[2]!);
   expect(outer[1]).toBeLessThanOrEqual(b[1]!);expect(outer[3]).toBeGreaterThanOrEqual(b[3]!);
   const s=new Survey("near");drawNortheastMulyankaOuter(s,k,false);
   expect(srf(s).some(t=>t.includes(".eastResidential."+k+".site"))).toBe(true);
  }
  const metrics=(["near","mid","far"] as const).map(lod=>{
   const s=new Survey(lod);drawEastResidentialGround(s);drawEastResidentialHouses(s);return measure(s.model({})).triangles;
  });
  expect(metrics[0]).toBeGreaterThan(metrics[1]!);
  expect(metrics[1]).toBeGreaterThan(metrics[2]!);
  expect(metrics[0]).toBeLessThan(9400);
  console.info("East Mulyanka first pass triangles by LOD",metrics);
 });
});
