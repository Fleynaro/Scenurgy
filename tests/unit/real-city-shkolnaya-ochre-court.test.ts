import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSourceEnvelope,modelReceipts,ownerCell} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer/geometry";
import {shkolnayaOchreCourt as e} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer/observed-shkolnaya-ochre-court";
import {shkolnayaEdgeEntrances} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer/observed-shkolnaya-edge";

const model=(lod:"near"|"mid"|"far",detail=true)=>{
 const s=new Survey(lod);
 expect(drawSourceEnvelope(s,e.owner,"pale",ownerCell(e.owner),detail)).toBe(true);
 return s.model();
};

describe("documented north courtyard of the 27 m Shkolnaya block",()=>{
 it("binds the facade to one exact surveyed edge and preserves the roof and the other side's three doors",()=>{
  expect(ownerCell(e.owner)).toBe("x11-z12");
  expect(modelReceipts[e.owner].map(p=>[p.src.index,p.h])).toEqual([[1314,27]]);
  const roofs=(m:ReturnType<typeof model>)=>m.meshes.flatMap(w=>(w.surfaces??[]).filter(r=>r.partType==="real-cities:sourceRoof")
   .flatMap(r=>Array.from(w.indices.slice(r.firstIndex,r.firstIndex+r.indexCount)).map(i=>Array.from(w.positions.slice(i*3,i*3+3)))));
  expect(roofs(model("near"))).toEqual(roofs(model("near",false)));
  const parts=model("near").meshes.flatMap(m=>m.surfaces??[]);
  const doors=shkolnayaEdgeEntrances.filter(a=>a.group===e.owner);
  expect(doors.map(a=>a.id)).toEqual(["1776284","1776285","1776283"]);
  for(const a of doors)expect(parts.find(p=>p.part.endsWith(".entry."+a.id+".canopy"))).toBeTruthy();
 });
 it("renders the three photographed finish classes without introducing a doorway or altering a second edge",()=>{
  const counts=[];
  for(const lod of ["near","mid","far"] as const){
   const parts=model(lod).meshes.flatMap(m=>m.surfaces??[]).filter(r=>r.part.includes(".ochreCourt."));
   for(const kind of ["shkolnayaCourtBrownField","shkolnayaCourtPalePier","shkolnayaCourtGlazedLoggia"])
    expect(parts.some(r=>r.partType==="real-cities:"+kind)).toBe(true);
   expect(parts.every(r=>r.part.includes(".3892297840.facade.1."))).toBe(true);
   expect(parts.some(r=>/door|entrance/i.test(r.partType??""))).toBe(false);
   counts.push(parts.reduce((n,r)=>n+r.indexCount/3,0));
  }
  expect(counts[0]).toBeLessThan(2600);
  expect(counts[0]).toBeGreaterThan(counts[1]!);
  expect(counts[1]).toBeGreaterThan(counts[2]!);
 });
});
