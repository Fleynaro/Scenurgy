import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSourceEnvelope,modelReceipts,ownerCell} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer/geometry";
import {shkolnayaEdgeEntrances} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer/observed-shkolnaya-edge";
import {shkolnayaSilverGable as e} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer/observed-shkolnaya-silver-gable";

const model=(lod:"near"|"mid"|"far",detail=true)=>{
 const s=new Survey(lod);
 expect(drawSourceEnvelope(s,e.owner,"pale",ownerCell(e.owner),detail)).toBe(true);
 return s.model();
};
const parts=(m:ReturnType<typeof model>)=>m.meshes.flatMap(v=>v.surfaces??[]);

describe("documented southwest street gable of archive residence 3892297840",()=>{
 it("binds only the 27 m physical end, not the adjacent source sides or entry receipts",()=>{
  expect(ownerCell(e.owner)).toBe("x11-z12");
  expect(modelReceipts[e.owner].map(p=>[p.src.index,p.h])).toEqual([[1314,27]]);
  const a=model("near"),roofs=(m:ReturnType<typeof model>)=>m.meshes.flatMap(w=>(w.surfaces??[]).filter(r=>r.partType==="real-cities:sourceRoof")
   .flatMap(r=>Array.from(w.indices.slice(r.firstIndex,r.firstIndex+r.indexCount)).map(i=>Array.from(w.positions.slice(i*3,i*3+3)))));
  expect(roofs(a)).toEqual(roofs(model("near",false)));
  const doors=shkolnayaEdgeEntrances.filter(q=>q.group===e.owner);
  expect(doors).toHaveLength(3);
  for(const d of doors)expect(parts(a).some(q=>q.part.endsWith(".entry."+d.id+".canopy"))).toBe(true);
  expect(parts(a).some(q=>q.part.includes(".facade.1.ochreCourt."))).toBe(true);
 });
 it("shows both glazed bands and preserves the exact outer plane in every LOD",()=>{
  let last=Infinity;
  for(const lod of ["near","mid","far"] as const){
   const f=model(lod),p=parts(f).filter(q=>q.part.includes(".silverGable."));
   expect(p.every(q=>q.part.includes(".3892297840.facade.4."))).toBe(true);
   for(const a of ["right-loggia","left-loggia"])expect(p.some(q=>q.part.includes("."+a+".")&&q.partType==="real-cities:silverGableLoggiaGlazing")).toBe(true);
   expect(p.some(q=>q.partType==="real-cities:silverGableWarmPanel")).toBe(true);
   expect(p.some(q=>/door|entrance/i.test(q.partType??""))).toBe(false);
   const counts=p.reduce((n,q)=>n+q.indexCount/3,0);
   expect(counts).toBeLessThan(Math.min(last,850));
   last=counts;
   const [a,b]=modelReceipts[e.owner][0]!.rings[0]!.slice(4,6),[x,z]=a!,[X,Z]=b!,dx=X!-x!,dz=Z!-z!,L=Math.hypot(dx,dz);
   for(const m of f.meshes)for(const r of m.surfaces??[]){
    if(!r.part.includes(".silverGable."))continue;
    for(const i of m.indices.slice(r.firstIndex,r.firstIndex+r.indexCount)){
     const [a,y,b]=m.positions.slice(i*3,i*3+3),d=(-(a!-x!)*dz+(b!-z!)*dx)/L;
     expect(d).toBeGreaterThanOrEqual(-.046);expect(d).toBeLessThanOrEqual(.001);
     expect(y).toBeGreaterThanOrEqual(0);expect(y).toBeLessThanOrEqual(27);
    }
   }
  }
 });
});
