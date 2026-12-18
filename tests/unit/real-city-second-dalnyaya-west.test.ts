import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSecondDalnyayaWest as draw,secondDalnyayaSource as src,secondDalnyayaCells as cells,secondDalnyayaHouses as houses} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/second-dalnyaya-west";
import base from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/archive-inventory.json";
import existing from "../../asset-packs/real-cities/perm/kondratovo/area/owners.json";
describe("2nd Dalnyaya public road west from the existing district",()=>{
 it("continues the same archive axis without restaging it",()=>{
  expect(src.oldConnectionCm).toEqual(base.streets.find(s=>s.id===src.road)!.lines![0]![0]);expect(src.roadPoints[0]!.map(m=>Math.round(100*m))).toEqual(src.oldConnectionCm);
  expect(src.roadLengthM).toBeGreaterThan(310);expect(src.roadLengthM).toBeLessThan(320);expect(src.sourcePageGapM).toBeLessThan(.05);
  expect(src.pages.map(a=>a.slice(0,2))).toEqual([["15/21490/9902",115],["15/21489/9902",17]]);
 });
 it("keeps all house identities, source-only elevations and empty footprints",()=>{
  expect(Object.keys(houses).sort()).toEqual(src.owners.map(r=>r.id).sort());expect(src.owners.some(x=>x.id in existing)).toBe(false);
  const all=draw(new Survey("near"));expect(all.groups).toBe(48);expect(all.sourceHeights).toBe(34);expect(all.footprints).toBe(17);
  expect(src.owners.filter(r=>r.kind==="urban-residential")).toHaveLength(22);
 });
 it("has the same ground/shell coverage in combined and streaming modes; outside means empty",()=>{
  const results=cells.map(cid=>draw(new Survey("far"),cid)),t=draw(new Survey("far"));
  for(const k of ["groups","roadTriangles","footprints","sourceHeights"] as const)expect(results.reduce((n,r)=>n+r[k],0)).toBe(t[k]);
  expect(draw(new Survey("far"),"x50-z50")).toEqual({groups:0,sourceHeights:0,footprints:0,roadTriangles:0});
 });
});
