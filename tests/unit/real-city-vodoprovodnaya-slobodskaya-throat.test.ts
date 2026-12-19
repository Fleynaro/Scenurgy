import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawLowerSlobodskayaVerge,lowerSlobodskayaVergeGeometry,vodSlobodskayaThroat as apron} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/lower-slobodskaya-verge";
import {lowerSlobodskayaRoadGeometry as road} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/lower-slobodskaya-road";
import mask from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/lower-slobodskaya-verge/vod-slobodskaya-throat.mask.json";

function area(t:number[][]){
 const [a,b,c]=t;
 return Math.abs((b![0]!-a![0]!)*(c![1]!-a![1]!)-(b![1]!-a![1]!)*(c![0]!-a![0]!))*.5;
}
const areaOf=(t:number[][][])=>t.reduce((s,p)=>s+area(p),0);
const names=(q:Survey)=>q.model().meshes.flatMap(m=>m.surfaces??[]).map(r=>r.part).filter(p=>p.startsWith("kondratovo.vodSlobodskayaThroat."));
describe("Vodoprovodnaya–Slobodskaya observed asphalt flare",()=>{
 it("preserves the two source axes and the protected paved estate geometry",()=>{
  expect(apron.source).toBe("15/21491/9902#160");expect(apron.axisShiftsM).toBe(0);
  expect(apron.cell).toBe("x4-z3");expect(apron.pavedOverlapM2).toBe(0);
  expect(mask.publicJunction[0]).toBeCloseTo(road.northJunction[0]!,5);
  expect(mask.publicJunction[1]).toBeCloseTo(road.northJunction[1]!,5);
  const owners=mask.surfaces.map(r=>r.part);
  for(const name of ["JunctionWalk.walk","JunctionWalk.apron","curb.crown","road.7678982","lowerSlobodskaya.road"]){
   expect(owners.some(p=>p.includes(name)),name).toBe(true);
  }
  expect(areaOf([...apron.paved,...apron.dryWear])).toBeCloseTo(apron.addedAsphaltM2,4);
  expect(apron.addedAsphaltM2).toBeCloseTo(23.892133,4);
 });
 it("partitions only exactly replaced ground, not the existing gate or sidewalk",()=>{
  const existing=lowerSlobodskayaVergeGeometry.cells["x4-z3"];
  expect(areaOf(existing.soil)-areaOf(apron.clipped.soil)).toBeCloseTo(apron.replacedSoilM2,4);
  expect(areaOf(existing.turf)-areaOf(apron.clipped.turf)).toBeCloseTo(apron.replacedTurfM2,4);
  expect(apron.keepTuftIndices.length).toBeLessThan(existing.tuft.length);
  for(const t of [...apron.paved,...apron.dryWear])for(const [x,z] of t){
   expect(x).toBeGreaterThan(424);expect(x).toBeLessThan(440);
   expect(z).toBeGreaterThan(304);expect(z).toBeLessThan(323);
  }
 });
 it("streams only in the existing cell at every detail level",()=>{
  const near=new Survey("near"),far=new Survey("far"),other=new Survey("near");
  drawLowerSlobodskayaVerge(near,"x4-z3");drawLowerSlobodskayaVerge(far,"x4-z3");drawLowerSlobodskayaVerge(other,"x5-z3");
  expect(names(near)).toHaveLength(2);expect(names(far)).toEqual(names(near));expect(names(other)).toHaveLength(0);
 });
});
