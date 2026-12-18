import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSourceEnvelope,modelReceipts,ownerCell} from
 "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer/geometry";
import {drawMulyankaNorthPublicEdge,mulyankaNorthVergeBounds,mulyankaNorthVergeEvidence,roofInkAtNorthVerge} from
 "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer/observed-mulyanka-north-verge";
describe("observed north Mulyanka road verge",()=>{
 it("retains two signed roof polygons and the archive height, applying pigment only",()=>{
  const keys=["1579955703","1579955783"] as const;
  const s=new Survey("near");
  for(const id of keys)expect(drawSourceEnvelope(s,id,"chalk",ownerCell(id))).toBe(true);
  for(const id of keys){
   const part=modelReceipts[id][0]!,m=s.model().meshes.find(m=>m.material==="real-cities:"+roofInkAtNorthVerge(id));
   expect(m).toBeDefined();
   const ranges=m!.surfaces!.filter(r=>r.part==="kondratovo.mulyanka."+id+"."+part.src.partId+".roof");
   expect(ranges).toHaveLength(1);
   for(const r of ranges)for(let k=r.firstIndex;k<r.firstIndex+r.indexCount;k++)
    expect(m!.positions[m!.indices[k]!*3+1]).toBe(part.h);
  }
  expect(roofInkAtNorthVerge("6798246684")).toBeUndefined();
 });
 it("does not paint or load any part outside its single cell/region",()=>{
  const s=new Survey("near"),lim=mulyankaNorthVergeBounds["x10-z17"];
  expect(drawMulyankaNorthPublicEdge(s,"x10-z16")).toBe(0);
  expect(drawMulyankaNorthPublicEdge(s,"x10-z17")).toBe(3);
  for(const m of s.model().meshes)for(let i=0;i<m.positions.length;i+=3){
   expect(m.positions[i]!).toBeGreaterThanOrEqual(lim[0]-.01);
   expect(m.positions[i]!).toBeLessThanOrEqual(lim[2]+.01);
   expect(m.positions[i+2]!).toBeGreaterThanOrEqual(lim[1]-.01);
   expect(m.positions[i+2]!).toBeLessThanOrEqual(lim[3]+.01);
  }
  expect(mulyankaNorthVergeEvidence.road).toBe("7678982");
  expect(mulyankaNorthVergeEvidence.walk).toBe("5382617");
 });
 it("uses detailed corrugation in normal Near only; full mode still retains fence, gate and trees",()=>{
  const flavors=[new Survey("near"),new Survey("mid"),new Survey("far"),new Survey("near","far")];
  const ts=flavors.map(s=>{drawMulyankaNorthPublicEdge(s);return s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);});
  console.info("Northern Mulyanka verge Near/Mid/Far/full triangles",ts);
  expect(ts[0]).toBeGreaterThan(ts[1]!);
  expect(ts[1]).toBeGreaterThan(ts[2]!);
  expect(ts[3]).toBeLessThan(1100);
  expect(flavors[3]!.model().meshes.flatMap(m=>m.surfaces??[]).some(a=>a.part.includes(".gate.sheet"))).toBe(true);
 });
});
