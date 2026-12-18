import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSourceEnvelope,modelReceipts,ownerCell} from
 "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer/geometry";
import {drawShkolnayaEdgeApproaches,shkolnayaEdgeWalkBounds,shkolnayaEdgeEntrances} from
 "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer/observed-shkolnaya-edge";
const ids=["3786336930","3892297840","4622394714"] as const;
const frame=(lod:"near"|"mid"|"far",base=lod)=>{
 const s=new Survey(lod,base);
 for(const id of ids)expect(drawSourceEnvelope(s,id,"chalk",ownerCell(id))).toBe(true);
 return s.model().meshes;
};
describe("source-owned east Shkolnaya block",()=>{
 it("binds nine independently identified entrances to intact originals",()=>{
  const models=frame("near"),surfaceIds=models.flatMap(m=>m.surfaces??[]).map(r=>r.part);
  expect(new Set(shkolnayaEdgeEntrances.map(e=>e.id)).size).toBe(9);
  for(const a of shkolnayaEdgeEntrances)
   expect(surfaceIds).toContain("kondratovo.shkolnaya-east.seam.entry."+a.id+".canopy");
  expect(surfaceIds.filter(p=>p.endsWith(".ramp"))).toHaveLength(6);
  expect(surfaceIds.some(p=>p.includes(".observed.mosaic."))).toBe(true);
  for(const id of ids)for(const part of modelReceipts[id]){
   const hasRoof=models.some(m=>(m.surfaces??[]).some(r=>r.part==="kondratovo.mulyanka."+id+"."+part.src.partId+".roof"
    && Math.abs(m.positions[3*m.indices[r.firstIndex]!+1]!-part.h)<.001));
   expect(hasRoof).toBe(true);
  }
 });
 it("joins only the three archived pedestrian routes without duplicating chunk draws",()=>{
  const cells=Object.keys(shkolnayaEdgeWalkBounds);
  expect(new Set(shkolnayaEdgeEntrances.map(a=>a.walk))).toEqual(new Set(["10008861","1773914","5912672"]));
  expect(cells.reduce((n,id)=>n+drawShkolnayaEdgeApproaches(new Survey("near"),id),0)).toBe(9);
  expect(drawShkolnayaEdgeApproaches(new Survey("mid"),"x8-z10")).toBe(0);
  expect(drawShkolnayaEdgeApproaches(new Survey("far"))).toBe(9);
 });
 it("reduces scene memory in manual and distant modes without removing the covered doors",()=>{
  const tri=(l:"near"|"mid"|"far",base=l)=>frame(l,base).reduce((n,m)=>n+m.indices.length/3,0);
  const a=tri("near"),b=tri("mid"),c=tri("far"),d=tri("near","far");
  console.info("Shkolnaya edge Near/Mid/Far/full triangles",a,b,c,d);
  expect(a).toBeGreaterThan(b);
  expect(b).toBeGreaterThan(c);
  expect(d).toBeLessThan(14000);
  expect(a).toBeLessThan(39000);
  expect(frame("near","far").flatMap(m=>m.surfaces??[]).filter(r=>r.part.endsWith(".canopy"))).toHaveLength(9);
 });
});
