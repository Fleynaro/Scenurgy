import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {owner} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-mid-archive/g4622388623";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-mid-archive/g4622388623.json";
import {yablokovaLowWing as e} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-mid-archive/observed-yablokova-low-wing";

const model=(lod:"near"|"mid"|"far",detail=true)=>{
 const s=new Survey(lod),f=owner.place(s,detail?"panorama":"archive");
 return {f,meshes:s.model().meshes};
};
describe("documented west Yablokova wing street elevation",()=>{
 it("copies all three roof caps and updates only one 27m source wall",()=>{
  expect(source.parts.map(p=>p.h)).toEqual([48,27,27]);
  const a=model("near"),roofs=(m:ReturnType<typeof model>)=>m.meshes.flatMap(w=>(w.surfaces??[]).filter(r=>r.partType==="real-cities:archiveRoof")
   .flatMap(r=>Array.from(w.indices.slice(r.firstIndex,r.firstIndex+r.indexCount)).map(i=>Array.from(w.positions.slice(i*3,i*3+3)))));
  expect(roofs(a)).toEqual(roofs(model("near",false)));
  expect(a.f.modeledEntrances).toBe(0);
  const parts=a.meshes.flatMap(m=>m.surfaces??[]);
  expect(parts.filter(p=>p.part.endsWith(".mintStairPier")).length).toBe(1);
  expect(e.panoramaKeys).toHaveLength(3);
 });
 it("shows silver loggias, the dark fascia, and a glazed outer volume without new access markers",()=>{
  const counts=[];
  for(const lod of ["near","mid","far"] as const){
   const parts=model(lod).meshes.flatMap(m=>m.surfaces??[]).filter(r=>r.part.includes(".lowWing."));
   expect(parts.some(r=>r.partType==="real-cities:lowWingSilverSpandrel")).toBe(true);
   expect(parts.some(r=>r.partType==="real-cities:lowWingCharcoalFascia")).toBe(true);
   expect(parts.every(r=>r.part.includes(".4622393773.0.wall0.3."))).toBe(true);
   expect(parts.some(r=>/door|entrance/i.test(r.partType??""))).toBe(false);
   expect(parts.filter(r=>r.partType==="real-cities:lowWingGroundShallowCap")).toHaveLength(lod==="far"?0:1);
   counts.push(parts.reduce((n,r)=>n+r.indexCount/3,0));
  }
  expect(counts[0]).toBeLessThan(2600);
  expect(counts[0]).toBeGreaterThan(counts[1]!);
  expect(counts[1]).toBeGreaterThan(counts[2]!);
 });
});
