import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {owner} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-mid-archive/g4622394713";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-mid-archive/g4622394713.json";
import {eastFacadeEvidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-mid-archive/facade-evidence";
import {yablokovaHighCourt as e} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-mid-archive/observed-yablokova-high-court";

const model=(lod:"near"|"mid"|"far",detail=true)=>{
 const s=new Survey(lod),f=owner.place(s,detail?"panorama":"archive");
 return {f,meshes:s.model().meshes};
};
describe("documented high Yablokova block court side",()=>{
 it("binds the correct recorded edge without touching the 48m roof and three street entrances",()=>{
  expect(source.parts.map(p=>p.h)).toEqual([48]);
  expect(eastFacadeEvidence[e.owner].entrances.map(p=>p.id)).toEqual(e.registeredEntrances);
  const a=model("near"),roofs=(m:ReturnType<typeof model>)=>m.meshes.flatMap(w=>(w.surfaces??[]).filter(r=>r.partType==="real-cities:archiveRoof")
   .flatMap(r=>Array.from(w.indices.slice(r.firstIndex,r.firstIndex+r.indexCount)).map(i=>Array.from(w.positions.slice(i*3,i*3+3)))));
  expect(roofs(a)).toEqual(roofs(model("near",false)));
  expect(a.f.modeledEntrances).toBe(3);
  const parts=a.meshes.flatMap(m=>m.surfaces??[]);
  expect(parts.filter(p=>p.part.endsWith(".hexPaint")).length).toBeGreaterThan(1);
  expect(parts.filter(p=>p.part.endsWith(".twinDoorPane")).length).toBeGreaterThanOrEqual(3);
 });
 it("distinguishes wide silver stacks from narrow stair piers and does not infer a court door",()=>{
  const counts=[];
  for(const lod of ["near","mid","far"] as const){
   const parts=model(lod).meshes.flatMap(m=>m.surfaces??[]).filter(r=>r.part.includes(".highCourt."));
   expect(parts.some(r=>r.partType==="real-cities:highCourtWideLoggiaApron")).toBe(true);
   expect(parts.some(r=>r.partType==="real-cities:highCourtPaleStairPier")).toBe(true);
   expect(parts.every(r=>r.part.includes(".wall0.3."))).toBe(true);
   expect(parts.some(r=>/door|entrance/i.test(r.partType??""))).toBe(false);
   counts.push(parts.reduce((n,r)=>n+r.indexCount/3,0));
  }
  expect(counts[0]).toBeLessThan(6000);
  expect(counts[0]).toBeGreaterThan(counts[1]!);
  expect(counts[1]).toBeGreaterThan(counts[2]!);
 });
});
