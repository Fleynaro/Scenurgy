import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSourceEnvelope,modelReceipts,ownerCell} from
 "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-first-block/geometry";
import {drawNifantovaObservedPaths,nifantovaObservedWalkBounds,nifantovaReadings} from
 "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-first-block/observed-nifantova";

const ids=["5413008086","5413011396","5170197746"] as const;
const rendered=(lod:"near"|"mid"|"far",detail=true,base=lod)=>{
 const s=new Survey(lod,base);
 for(const id of ids)expect(drawSourceEnvelope(s,id,"chalk",ownerCell(id),detail)).toBe(true);
 return s.model().meshes;
};
describe("three independent Nifantova frontage owners",()=>{
 it("binds four and only four supported porches to the unchanged building shells",()=>{
  const meshes=rendered("near");
  const parts=meshes.flatMap(m=>m.surfaces??[]).map(r=>r.part);
  expect(parts.filter(p=>p.endsWith(".canopy"))).toHaveLength(4);
  for(const a of nifantovaReadings.doors) expect(parts).toContain("kondratovo.nifantova.frontage.entry."+a.id+".canopy");
  expect(parts.some(p=>p.includes(".observed.hex."))).toBe(true);
  for(const id of ids)for(const part of modelReceipts[id]){
   const roofParts=meshes.flatMap(m=>(m.surfaces??[]).filter(r=>r.part==="kondratovo.mulyanka."+id+"."+part.src.partId+".roof").map(r=>({m,r})));
   expect(roofParts.length).toBeGreaterThan(0);
   for(const {m,r} of roofParts)for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i++)
    expect(m.positions[3*m.indices[i]!+1]).toBeCloseTo(part.h,4);
  }
  expect(rendered("near",false).flatMap(m=>m.surfaces??[]).some(r=>r.part.includes(".observed."))).toBe(false);
 });
 it("keeps all access legs visible independently of the source shells",()=>{
  const ids=Object.keys(nifantovaObservedWalkBounds);
  expect(drawNifantovaObservedPaths(new Survey("near"),"x8-z10")).toBe(0);
  expect(ids.reduce((n,id)=>n+drawNifantovaObservedPaths(new Survey("near"),id),0)).toBe(5);
  expect(drawNifantovaObservedPaths(new Survey("far"))).toBe(5);
 });
 it("has a bounded distance workload",()=>{
  const counts=(["near","mid","far"] as const).map(l=>rendered(l).reduce((n,m)=>n+m.indices.length/3,0));
  console.info("Nifantova owner triangles Near/Mid/Far",counts);
  expect(counts[0]).toBeLessThan(31000);
  const city=rendered("near",true,"far"), tri=city.reduce((n,m)=>n+m.indices.length/3,0);
  expect(tri).toBeLessThan(12000);
  expect(city.flatMap(m=>m.surfaces??[]).filter(r=>r.part.endsWith(".canopy"))).toHaveLength(4);
  expect(counts[0]).toBeGreaterThan(counts[1]!);
  expect(counts[1]).toBeGreaterThan(counts[2]!);
 });
});
