import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {owner} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-mid-archive/g4622388623";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-mid-archive/g4622388623.json";
import {yablokovaMintTower as e} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-mid-archive/observed-yablokova-mint-tower";

const model=(lod:"near"|"mid"|"far",detail=true)=>{
 const s=new Survey(lod),f=owner.place(s,detail?"panorama":"archive");
 return {f,meshes:s.model().meshes};
};
describe("documented northwestern mint and ochre tower",()=>{
 it("binds only archival edge 2 and keeps the original adjacent roofs and access",()=>{
  const a=model("near"),roofs=(m:ReturnType<typeof model>)=>m.meshes.flatMap(w=>(w.surfaces??[]).filter(r=>r.partType==="real-cities:archiveRoof")
   .flatMap(r=>Array.from(w.indices.slice(r.firstIndex,r.firstIndex+r.indexCount)).map(i=>Array.from(w.positions.slice(i*3,i*3+3)))));
  expect(source.parts.map(p=>p.h)).toEqual([48,27,27]);
  expect(roofs(a)).toEqual(roofs(model("near",false)));
  expect(a.f.modeledEntrances).toBe(0);
  expect(a.meshes.flatMap(m=>m.surfaces??[]).filter(p=>p.part.endsWith(".mintStairPier")).length).toBe(1);
  expect(e.primary).not.toBe(e.overview);
 });
 it("shows a continuous dark-mint panel with separate paint and shallow visual glass without invented access",()=>{
  const counts=[];
  for(const lod of ["near","mid","far"] as const){
   const parts=model(lod).meshes.flatMap(m=>m.surfaces??[]).filter(r=>r.part.includes(".mintTower."));
   expect(parts.some(r=>r.partType==="real-cities:mintTowerPanel")).toBe(true);
   expect(parts.some(r=>r.partType==="real-cities:mintTowerPaintHex")).toBe(true);
   expect(parts.every(r=>r.part.includes(".4622388573.0.wall0.2."))).toBe(true);
   expect(parts.some(r=>/door|entrance/i.test(r.partType??""))).toBe(false);
   expect(parts.filter(r=>r.partType==="real-cities:mintTowerTealVestibule")).toHaveLength(lod==="far"?0:3);
   counts.push(parts.reduce((n,r)=>n+r.indexCount/3,0));
  }
  expect(counts[0]).toBeLessThan(2600);
  expect(counts[0]).toBeGreaterThan(counts[1]!);
  expect(counts[1]).toBeGreaterThan(counts[2]!);
 });
});
