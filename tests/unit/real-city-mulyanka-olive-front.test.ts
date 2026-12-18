import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSourceEnvelope,modelReceipts,ownerCell} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer/geometry";
import {mulyankaOliveFront as e} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer/observed-mulyanka-olive-front";
import {mulyankaWestEntrances} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer/observed-mulyanka-west";

const model=(lod:"near"|"mid"|"far",detail=true)=>{
 const s=new Survey(lod);
 expect(drawSourceEnvelope(s,e.owner,"pale",ownerCell(e.owner),detail)).toBe(true);
 return s.model();
};

describe("two panorama-matched olive rounds around the west Mulyanka loggias",()=>{
 it("binds only the photographed 27m face and retains original roofs and both entrance ramps",()=>{
  expect(ownerCell(e.owner)).toBe("x10-z12");
  expect(modelReceipts[e.owner].map(p=>p.h)).toEqual([36,27,36]);
  const roofs=(m:ReturnType<typeof model>)=>m.meshes.flatMap(w=>(w.surfaces??[]).filter(r=>r.partType==="real-cities:sourceRoof")
   .flatMap(r=>Array.from(w.indices.slice(r.firstIndex,r.firstIndex+r.indexCount)).map(i=>Array.from(w.positions.slice(i*3,i*3+3)))));
  expect(roofs(model("near"))).toEqual(roofs(model("near",false)));
  const parts=model("near").meshes.flatMap(m=>m.surfaces??[]);
  const doors=mulyankaWestEntrances.filter(x=>x.g===e.owner&&x.part===e.part);
  expect(doors.map(a=>a.id).sort()).toEqual([...e.doors].sort());
  for(const a of doors){
   expect(parts.find(p=>p.part.endsWith(".entry."+a.id+".overhang"))).toBeTruthy();
   expect(parts.find(p=>p.part.endsWith(".entry."+a.id+".ramp"))).toBeTruthy();
  }
 });
 it("shows all four olive piers on the original exterior plane with a conservative LOD budget",()=>{
  const counts=[];
  for(const lod of ["near","mid","far"] as const){
   const parts=model(lod).meshes.flatMap(m=>m.surfaces??[]).filter(p=>p.part.includes(".oliveFront."));
   const piers=new Set(parts.filter(p=>p.partType==="real-cities:observedOlivePier").map(p=>p.part.match(/bay-\d+/)?.[0]));
   expect(piers.size).toBe(4);
   expect(parts.some(p=>p.partType==="real-cities:oliveFrontLoggiaGlass")).toBe(true);
   expect(parts.every(p=>p.part.includes(".3445054515.facade.1."))).toBe(true);
   counts.push(parts.reduce((n,r)=>n+r.indexCount/3,0));
  }
  expect(counts[0]).toBeLessThan(2800);
  expect(counts[0]).toBeGreaterThan(counts[1]!);
  expect(counts[1]).toBeGreaterThan(counts[2]!);
 });
});
