import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSourceEnvelope,modelReceipts,ownerCell} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-first-block/geometry";
import {nifantovaPaintedEndsEvidence as e} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-first-block/observed-nifantova-painted-ends";
import {nifantovaReadings} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-first-block/observed-nifantova";

const model=(lod:"near"|"mid"|"far",detail=true)=>{
 const s=new Survey(lod);
 expect(drawSourceEnvelope(s,e.owner,"pale",ownerCell(e.owner),detail)).toBe(true);
 return s.model();
};

describe("two documented ends of the Nifantova 42 m volume",()=>{
 it("selects just the two exterior end planes while preserving the original three parts and two entrances",()=>{
  expect(ownerCell(e.owner)).toBe("x13-z13");
  expect(modelReceipts[e.owner].map(p=>p.h)).toEqual([45,45,42]);
  const roofs=(m:ReturnType<typeof model>)=>m.meshes.flatMap(w=>(w.surfaces??[]).filter(r=>r.partType==="real-cities:sourceRoof")
   .flatMap(r=>Array.from(w.indices.slice(r.firstIndex,r.firstIndex+r.indexCount)).map(i=>Array.from(w.positions.slice(i*3,i*3+3)))));
  expect(roofs(model("near"))).toEqual(roofs(model("near",false)));
  const parts=model("near").meshes.flatMap(m=>m.surfaces??[]);
  const newEnds=parts.filter(p=>p.partType==="real-cities:nifantovaWarmGreyEnd").map(p=>p.part.split(".").slice(-4).join(".")).sort();
  expect(newEnds).toEqual(["facade.14.paintedEnd.warm-grey","facade.9.paintedEnd.warm-grey"]);
  const doors=nifantovaReadings.doors.filter(a=>a.owner===e.owner);
  expect(doors.map(a=>a.id)).toEqual(["665021","665020"]);
  for(const a of doors)expect(parts.find(p=>p.part.endsWith(".entry."+a.id+".canopy"))).toBeTruthy();
 });
 it("stays at a small LOD budget and puts no apertures or new doors in the painted end walls",()=>{
  const counts=[];
  for(const lod of ["near","mid","far"] as const){
   const parts=model(lod).meshes.flatMap(m=>m.surfaces??[]).filter(r=>r.part.includes(".paintedEnd."));
   expect(parts.some(r=>r.partType==="real-cities:nifantovaCastHexPaint")).toBe(true);
   expect(parts.every(r=>r.part.includes(".5170198016.facade.9.")||r.part.includes(".5170198016.facade.14."))).toBe(true);
   expect(parts.some(r=>/window|door|entrance/i.test(r.partType??""))).toBe(false);
   counts.push(parts.reduce((n,r)=>n+r.indexCount/3,0));
  }
  expect(counts[0]).toBeLessThan(275);
  expect(counts[2]).toBeLessThan(counts[1]!);
 });
});
