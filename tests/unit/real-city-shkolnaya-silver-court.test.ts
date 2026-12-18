import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSourceEnvelope,modelReceipts,ownerCell} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer/geometry";
import {shkolnayaEdgeEntrances} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer/observed-shkolnaya-edge";
import {shkolnayaSilverCourt as e} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer/observed-shkolnaya-silver-court";

const model=(lod:"near"|"mid"|"far",detail=true)=>{
 const s=new Survey(lod);
 expect(drawSourceEnvelope(s,e.owner,"pale",ownerCell(e.owner),detail)).toBe(true);
 return s.model();
};

describe("documented silver southeast face of archive residence 4622394714",()=>{
 it("binds the signed face to x12-z12 and preserves the exact roof and three opposite entrances",()=>{
  expect(ownerCell(e.owner)).toBe("x12-z12");
  expect(modelReceipts[e.owner].map(p=>[p.src.index,p.h])).toEqual([[1313,27]]);
  const roofs=(m:ReturnType<typeof model>)=>m.meshes.flatMap(w=>(w.surfaces??[]).filter(r=>r.partType==="real-cities:sourceRoof")
   .flatMap(r=>Array.from(w.indices.slice(r.firstIndex,r.firstIndex+r.indexCount)).map(i=>Array.from(w.positions.slice(i*3,i*3+3)))));
  expect(roofs(model("near"))).toEqual(roofs(model("near",false)));
  const parts=model("near").meshes.flatMap(m=>m.surfaces??[]);
  const doors=shkolnayaEdgeEntrances.filter(x=>x.group===e.owner);
  expect(doors.map(a=>a.id)).toEqual(["617883","617881","617882"]);
  for(const a of doors)expect(parts.find(p=>p.part.endsWith(".entry."+a.id+".canopy"))).toBeTruthy();
 });
 it("shows lightweight silver loggias and two witnessed cover frames, not new navigable entrances",()=>{
  const counts=[];
  for(const lod of ["near","mid","far"] as const){
   const parts=model(lod).meshes.flatMap(m=>m.surfaces??[]).filter(p=>p.part.includes(".silverCourt."));
   expect(parts.some(p=>p.partType==="real-cities:silverCourtLoggiaGlazing")).toBe(true);
   expect(parts.every(p=>p.part.includes(".4622394714.facade.0."))).toBe(true);
   expect(parts.some(p=>/entrance|door/i.test(p.partType??""))).toBe(false);
   expect(parts.filter(p=>p.partType==="real-cities:silverCourtGlazedCanopy")).toHaveLength(lod==="far"?0:2);
   counts.push(parts.reduce((n,r)=>n+r.indexCount/3,0));
  }
  expect(counts[0]).toBeLessThan(2600);
  expect(counts[0]).toBeGreaterThan(counts[1]!);
  expect(counts[1]).toBeGreaterThan(counts[2]!);
 });
});
