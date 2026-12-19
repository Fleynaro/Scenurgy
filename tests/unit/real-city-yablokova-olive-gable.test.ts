import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {owner} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-mid-archive/g4556209861";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-mid-archive/g4556209861.json";
import {yablokovaOliveGable as evidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-mid-archive/observed-yablokova-olive-gable";
import mosaic from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-mid-archive/observed-yablokova-olive-gable.generated.json";

const model=(lod:"near"|"mid"|"far",detail=true)=>{
 const s=new Survey(lod),f=owner.place(s,detail?"panorama":"archive");
 return {f,meshes:s.model().meshes};
};
describe("documented orange and olive Yablokova gable",()=>{
 it("binds only the original 21 m part, with the original multipart roof and entrance counts unchanged",()=>{
  const a=model("near"),roofs=(m:ReturnType<typeof model>)=>m.meshes.flatMap(w=>(w.surfaces??[]).filter(r=>r.partType==="real-cities:archiveRoof")
   .flatMap(r=>Array.from(w.indices.slice(r.firstIndex,r.firstIndex+r.indexCount)).map(i=>Array.from(w.positions.slice(i*3,i*3+3)))));
  expect(source.parts.map(p=>p.h)).toEqual([42,27,21]);
  expect(roofs(a)).toEqual(roofs(model("near",false)));
  expect(a.f.modeledEntrances).toBe(a.f.sourceEntranceCount);
  expect(evidence.primary).not.toEqual(evidence.confirmation);
 });
 it("keeps all paint vertices in the original facade plane at every geometric LOD",()=>{
  const [a,b]=source.parts[2]!.polys[0]!.rings[0]!.slice(6,8),[x,z]=a!.map(u=>u/100),[X,Z]=b!.map(u=>u/100);
  const dx=X!-x!,dz=Z!-z!,L=Math.hypot(dx,dz);
  for(const lod of ["near","mid","far"] as const){
   let count=0;
   for(const m of model(lod).meshes)for(const r of m.surfaces??[]){
    if(!r.part.includes(".oliveGable."))continue;
    expect(r.part).toContain(".4555972341.0.wall0.6.");
    for(const i of m.indices.slice(r.firstIndex,r.firstIndex+r.indexCount)){
     const [a,y,b]=m.positions.slice(i*3,i*3+3),u=((a!-x!)*dx+(b!-z!)*dz)/L;
     expect(Math.abs((a!-x!)*dz-(b!-z!)*dx)/L).toBeLessThan(.001);
     expect(u).toBeGreaterThanOrEqual(-.001);expect(u).toBeLessThanOrEqual(L+.001);
     expect(y).toBeGreaterThanOrEqual(0);expect(y).toBeLessThanOrEqual(21);
    }
    count+=r.indexCount/3;
   }
   expect(count).toBeGreaterThan(30);expect(count).toBeLessThan(400);
  }
 });
 it("covers the paint rectangle exactly once within quantization tolerance",()=>{
  let total=0;
  for(const triangles of Object.values(mosaic))for(const [a,b,c,d,e,f] of triangles){
   for(const v of [a,b,c,d,e,f]){expect(v).toBeGreaterThanOrEqual(0);expect(v).toBeLessThanOrEqual(1);}
   const area=.5*Math.abs((c!-a!)*(f!-b!)-(d!-b!)*(e!-a!));
   expect(area).toBeGreaterThan(1e-10);total+=area;
  }
  expect(total).toBeCloseTo(1,5);
 });
});
