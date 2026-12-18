import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {house,slobodskayaThirtyExterior as src} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/rough-ne/1580384364";
import {northeastLoads} from "../../asset-packs/real-cities/perm/kondratovo/rough-ne";
const area=(t:number[][])=>Math.abs(t.reduce((sum,a,i)=>{const b=t[(i+1)%t.length]!;return sum+a[0]!*b[2]!-b[0]!*a[2]!;},0))/2;
const parts=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces??[]).map(r=>r.part);
describe("Slobodskaya №30/31 original five-volume owner",()=>{
 it("binds every shape to its recorded part and removes the covered lower roof",()=>{
  expect(house.source.parts.map(p=>[p.id,p.h])).toEqual([["1580394884",6],["6985987590",8],["6985987730",3],["6985987830",3],["6985987900",3]]);
  for(const p of src.parts){
   const ring=house.source.parts.find(x=>x.id===p.id)!.polys[0]!.rings[0]!;
   expect(p.walls).toHaveLength(ring.length);
   for(const [i,[a,b]] of ring.entries()){
    expect(p.walls[i]![0]![0]).toBeCloseTo(a/100,5);
    expect(p.walls[i]![0]![2]).toBeCloseTo(b/100,5);
   }
   expect(p.roof.reduce((s,t)=>s+area(t),0)).toBeCloseTo(p.areaM2,4);
  }
  expect(src.parts[0]!.areaM2).toBeCloseTo(146.922361);
  expect(src.parts[1]!.areaM2).toBeCloseTo(164.4305);
 });
 it("shows a supported visible open porch and no invented mapped entry",()=>{
  const near=new Survey("near"),mid=new Survey("mid"),far=new Survey("far"),raw=new Survey("near");
  const f=house.place(near);house.place(mid);house.place(far);house.place(raw,"archive");
  expect(f.windows).toBeGreaterThanOrEqual(13);expect(f.doors).toBe(0);
  const a=parts(near),b=parts(far),r=parts(raw),prefix=".p6985987730.";
  expect(a.filter(n=>n.includes(prefix)&&n.includes(".post"))).toHaveLength(4);
  expect(a.some(n=>n.includes(prefix)&&n.endsWith(".soffit"))).toBe(true);
  expect(b.some(n=>n.includes(prefix)&&n.endsWith(".roof"))).toBe(true);
  expect(r.some(n=>n.includes(".post")||n.includes("chimney")||n.includes("roofLight"))).toBe(false);
  expect(a.length).toBeGreaterThan(parts(mid).length);
  expect(a.some(n=>n.includes(".p6985987900.")&&n.includes(".witnessedGlazing"))).toBe(false);
 });
 it("changes neither the one-owner stream registration nor the asset id",async()=>{
  expect(house.card.id).toBe("kondratovo-draft-1580384364");
  expect(await northeastLoads[src.id]!()).toBe(house.place);
 });
});
