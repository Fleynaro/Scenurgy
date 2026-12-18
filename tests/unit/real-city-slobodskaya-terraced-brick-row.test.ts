import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSlobodskayaBrickRow,slobodskayaBrickRowBounds,slobodskayaBrickRowSourceIds,slobodskayaBrickRowSource as data} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/slobodskaya-terraced-brick-row";
const surfaces=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces??[]);
const draw=(panorama=true,visible=true,lod:"near"|"mid"|"far"="near")=>{const s=new Survey(lod);drawSlobodskayaBrickRow(s,undefined,false,panorama,visible);return s;};
describe("Slobodskaya street-facing attached row",()=>{
 it("tracks all distinct source IDs on one continuous six metre support",()=>{
  expect(new Set(slobodskayaBrickRowSourceIds).size).toEqual(5);
  expect(data.base.ref).toEqual({index:951,id:"1580386814",part:"1580394744",height:6});
  expect(data.units).toHaveLength(5);expect(data.units.every(x=>x.ref.height===8&&x.supportedRatio>.987)).toBe(true);
  expect(data.aux).toHaveLength(2);expect(data.clearanceM).toBeGreaterThan(12.5);
  expect(data.base.roofCoverageM2+data.base.exposedCapM2).toBeCloseTo(data.base.areaM2,5);
 });
 it("stitches the published southern throat without duplicating any asphalt",()=>{
  const a=data.southRoad;
  expect(a.ref).toEqual({id:"16017385",index:160});
  expect(a.axis[0]).toEqual([483.608742,164.410719]);
  expect(a.axis[1]).toEqual([505.881906,54.622709]);
  expect(a.sourceResidualM).toBeLessThan(.00001);
  expect(a.widthM).toEqual(5.8);
  expect(a.publishedOverlapM2).toEqual(0);
  expect(a.areaM2).toBeCloseTo(a.lengthM*a.widthM,2);
 });
 it("emits only three surveyed roofs in detail, leaving original eight metre heights",()=>{
  const scenic=surfaces(draw()),plain=surfaces(draw(false));
  for(const [i,unit] of data.units.entries()){
   const pre=".p"+unit.ref.part+".";
   expect(scenic.some(x=>x.part.includes(pre+"surveyedRoof"))).toBe(i<3);
   expect(scenic.some(x=>x.part.includes(pre+"archiveRoof"))).toBe(i>=3);
   expect(plain.some(x=>x.part.includes(pre+"archiveRoof"))).toBe(true);
  }
  expect(plain.some(x=>x.part.includes("streetFace"))).toBe(false);
  const max=(s:Survey)=>Math.max(...s.model().meshes.flatMap(m=>Array.from(m.positions).filter((_,i)=>i%3===1)));
  expect(max(draw())).toBeCloseTo(8,5);expect(max(draw(false))).toBeCloseTo(8,5);
 });
 it("never adds private entries and closes masked roof components once",()=>{
  const scenic=surfaces(draw()),filtered=surfaces(draw(true,false));
  expect(scenic.some(p=>/entry|door/i.test(p.part))).toBe(false);
  expect(scenic.some(p=>p.part.includes("sectionFallback"))).toBe(false);
  for(const unit of data.units.slice(3)){
   expect(filtered.some(p=>p.part.includes(".p"+unit.ref.part+"."))).toBe(false);
   expect(filtered.some(p=>p.part.includes("sectionFallback."+unit.ref.part))).toBe(true);
  }
  expect(surfaces(draw(true,true,"far")).some(p=>p.part.includes("mullion"))).toBe(false);
 });
 it("has one world cell owner per clipped surface, with no second geometry pass",()=>{
  const all=drawSlobodskayaBrickRow(new Survey("near"));
  const keys=Object.keys(slobodskayaBrickRowBounds);
  expect(keys.sort()).toEqual(["x4-z0","x4-z1","x5-z0","x5-z1"]);
  expect(keys.reduce((n,k)=>n+drawSlobodskayaBrickRow(new Survey("near"),k).triangles,0)).toEqual(all.triangles);
 });
});