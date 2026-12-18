import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSourceEnvelope,ownerCell} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-first-block/geometry";
import {mulyankaSoutheastEvidence as e} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-first-block/observed-mulyanka-southeast";
import {nifantovaReadings} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-first-block/observed-nifantova";

const model=(lod:"near"|"mid"|"far",detail=true)=>{
 const s=new Survey(lod);
 expect(drawSourceEnvelope(s,e.owner,"pale",ownerCell(e.owner),detail)).toBe(true);
 return s.model();
};

describe("southeast Mulyanka court-facing archive building",()=>{
 it("selects just the two documented source clips and never touches their existing roof caps",()=>{
  expect(ownerCell(e.owner)).toBe("x13-z12");
  const roofs=(m:ReturnType<typeof model>)=>m.meshes.flatMap(w=>(w.surfaces??[]).filter(r=>r.partType==="real-cities:sourceRoof")
   .flatMap(r=>Array.from(w.indices.slice(r.firstIndex,r.firstIndex+r.indexCount)).map(i=>Array.from(w.positions.slice(i*3,i*3+3)))));
  expect(roofs(model("near"))).toEqual(roofs(model("near",false)));
  expect(roofs(model("near")).every(p=>p[1]===48)).toBe(true);
  expect(model("near").meshes.flatMap(m=>m.surfaces??[]).filter(r=>r.part.endsWith(".archiveCap")).map(r=>r.part.split(".").slice(-3).join("." )).sort()).toEqual(["facade.11.archiveCap","facade.19.archiveCap"]);
  expect(nifantovaReadings.doors.filter(a=>a.owner===e.owner).map(a=>a.id)).toEqual(["774167"]);
  const s=new Survey("near");expect(drawSourceEnvelope(s,e.owner,"pale","x12-z12")).toBe(false);
 });
 it("keeps paint on the one identified end, glazing on the outward facets and omits the technical seam",()=>{
  for(const lod of ["near","mid","far"] as const){
   const parts=model(lod).meshes.flatMap(m=>m.surfaces??[]).filter(r=>r.part.includes(".mulyankaSE."));
   expect(parts.some(r=>r.partType==="real-cities:seObservedHexPaint")).toBe(true);
   expect(parts.some(r=>r.partType==="real-cities:seObservedRecessGlazing")).toBe(true);
   for(const p of parts){
    const m=/\.facade\.(\d+)\.mulyankaSE\.(\d+)\./.exec(p.part);
    expect(m).toBeTruthy();
    const [edge,index]=m!.slice(1).map(Number);
    const plan=e.elevations.find(f=>f.index===index)!;
    if(p.partType==="real-cities:seObservedHexPaint")expect([edge,index]).toEqual([13,1341]);
    else expect((plan.faces as readonly number[]).includes(edge!)||"end" in plan&&edge===plan.end).toBe(true);
   }
   expect(parts.some(r=>/entrance|door/i.test(r.partType??""))).toBe(false);
  }
  const count=(l:"near"|"mid"|"far")=>model(l).meshes.flatMap(m=>m.surfaces??[])
   .filter(r=>r.part.includes(".mulyankaSE.")).reduce((n,r)=>n+r.indexCount/3,0);
  expect(count("near")).toBeLessThan(5_000);
  expect(count("near")).toBeGreaterThan(count("mid"));
  expect(count("mid")).toBeGreaterThan(count("far"));
 });
});
