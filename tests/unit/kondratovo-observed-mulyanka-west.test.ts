import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSourceEnvelope,modelReceipts,ownerCell} from
 "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer/geometry";
import {drawMulyankaWestObservedGround,mulyankaWestObservedBounds,mulyankaWestEntrances,mulyankaWestEvidence} from
 "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer/observed-mulyanka-west";
const ids=["3786332310","3786334100"] as const;
function models(lod:"near"|"mid"|"far",base=lod){
 const s=new Survey(lod,base);
 for(const id of ids)expect(drawSourceEnvelope(s,id,"chalk",ownerCell(id))).toBe(true);
 return s.model().meshes;
}
describe("Mulyanka west observed local front",()=>{
 it("binds nine source doors while retaining all intended roof heights",()=>{
  const geometry=models("near"),surfaceIds=geometry.flatMap(m=>m.surfaces??[]).map(r=>r.part);
  for(const a of mulyankaWestEntrances)
   expect(surfaceIds).toContain("kondratovo.mulyanka-west.survey.entry."+a.id+".overhang");
  expect(surfaceIds.filter(p=>p.endsWith(".overhang"))).toHaveLength(9);
  expect(surfaceIds.filter(p=>p.endsWith(".ramp"))).toHaveLength(7);
  for(const id of ids)for(const part of modelReceipts[id]){
   const hasRoof=geometry.some(m=>(m.surfaces??[]).some(r=>r.part==="kondratovo.mulyanka."+id+"."+part.src.partId+".roof"
    && Math.abs(m.positions[3*m.indices[r.firstIndex]!+1]!-part.h)<.001));
   expect(hasRoof).toBe(true);
  }
 });
 it("repairs only the clipped west approach and keeps lawn fixtures outside the building owner",()=>{
  expect(mulyankaWestEvidence.cut[0]).toBeCloseTo(1031.5701,4);
  expect(mulyankaWestEvidence.walkJunction[0]).toBeCloseTo(996.8542,4);
  expect(new Set(mulyankaWestEntrances.map(a=>a.walk))).toEqual(new Set(["2001402","14662015","10008861","10072537"]));
  const keys=Object.keys(mulyankaWestObservedBounds);
  expect(keys.reduce((n,id)=>n+drawMulyankaWestObservedGround(new Survey("near"),id),0)).toBe(12);
  const s=new Survey("near");drawMulyankaWestObservedGround(s);
  expect(s.model().meshes.flatMap(m=>m.surfaces??[]).some(r=>r.part.includes("yard.2.roof"))).toBe(true);
 });
 it("retains detailed streaming and omits costly tiny repeats in the compact full preview",()=>{
  const t=(l:"near"|"mid"|"far",b=l)=>models(l,b).reduce((n,m)=>n+m.indices.length/3,0);
  const a=t("near"),b=t("mid"),c=t("far"),d=t("near","far");
  console.info("Mulyanka west Near/Mid/Far/full triangles",a,b,c,d);
  expect(a).toBeGreaterThan(b);
  expect(b).toBeGreaterThan(c);
  expect(d).toBeLessThan(8500);
  expect(a).toBeLessThan(26000);
 });
});
