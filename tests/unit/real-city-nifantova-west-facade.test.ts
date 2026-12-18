import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSourceEnvelope,ownerCell} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-first-block/geometry";
import {nifantovaReadings} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-first-block/observed-nifantova";
import {nifantovaWestEvidence as e} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-first-block/observed-nifantova-west";
import src from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-first-block/source.json";

describe("evidence-matched west side of the 36 m Nifantova volume",()=>{
 it("leaves all archive roof faces, physical parts and the neighboring official entrance intact",()=>{
  const full=new Survey("near"),mass=new Survey("near");
  expect(drawSourceEnvelope(full,"5413011396","pale",ownerCell("5413011396"))).toBe(true);
  expect(drawSourceEnvelope(mass,"5413011396","pale",ownerCell("5413011396"),false)).toBe(true);
  const roofs=(s:Survey)=>s.model().meshes.flatMap(m=>(m.surfaces??[]).filter(r=>r.partType==="real-cities:sourceRoof")
   .flatMap(r=>Array.from(m.indices.slice(r.firstIndex,r.firstIndex+r.indexCount)).map(i=>Array.from(m.positions.slice(i*3,i*3+3)))));
  expect(roofs(full)).toEqual(roofs(mass));
  expect(src.groups["5413011396"].map(p=>[p.src.partId,p.h])).toEqual([["5197378396",36],["5170197136",42]]);
  expect(nifantovaReadings.doors.filter(x=>x.owner==="5413011396").map(x=>[x.id,x.part])).toEqual([["779504","5170197136"]]);
  expect(e.officialEntrance).toBe(false);
 });
 it("draws the full west glass cadence and the orange header only on the witnessed wall",()=>{
  const counts=[];
  for(const lod of ["near","mid","far"] as const){
   const f=new Survey(lod);drawSourceEnvelope(f,"5413011396","pale");
   const parts=f.model().meshes.flatMap(m=>m.surfaces??[]);
   const west=parts.filter(p=>p.part.includes(".westSide."));
   for(const p of west)expect(p.part).toContain(".5197378396.facade.1.");
   expect(west.filter(p=>p.partType==="real-cities:observedOrangeVestibuleHeader")).toHaveLength(1);
   expect(west.filter(p=>p.partType==="real-cities:westWitnessedVestibuleGlazing")).toHaveLength(2);
   expect(west.filter(p=>p.partType==="real-cities:westLoggiaCladding").length).toBeGreaterThan(110);
   counts.push(west.reduce((a,p)=>a+p.indexCount/3,0));
  }
  expect(counts[0]).toBeGreaterThan(counts[1]!);
  expect(counts[1]).toBeGreaterThan(counts[2]!);
  expect(counts[0]).toBeLessThan(6000);
 });
});
