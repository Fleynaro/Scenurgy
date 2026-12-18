import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {house,slobodskaya32Roof as src} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/rough-ne/1580394984";
import {northeastLoads} from "../../asset-packs/real-cities/perm/kondratovo/rough-ne";
const area=(t:number[][])=>Math.abs(t.reduce((sum,a,i)=>{const b=t[(i+1)%t.length]!;return sum+a[0]!*b[2]!-b[0]!*a[2]!;},0))/2;
const parts=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces??[]).map(r=>r.part);
describe("Slobodskaya №32 surveyed roof and visible exterior",()=>{
 it("ties every edge to the original plan and the complete roof to its exact area",()=>{
  expect(house.source.parts[0]!.h).toBe(6);
  const ring=house.source.parts[0]!.polys[0]!.rings[0]!;
  expect(src.borders).toHaveLength(ring.length);
  for(const [i,p] of ring.entries()){
   const q=src.borders[i]![0]!;
   expect(q[0]).toBeCloseTo(p[0]/100,5);
   expect(q[2]).toBeCloseTo(p[1]/100,5);
  }
  expect(src.roof.reduce((s,t)=>s+area(t),0)).toBeCloseTo(src.areaM2,4);
  expect(Math.max(...src.borders[5]!.map(p=>p[1]!))).toBeCloseTo(9.3202,4);
 });
 it("shows only witnessed glazing and a closed surround, not an archive change or a new access path",()=>{
  const near=new Survey("near"),mid=new Survey("mid"),far=new Survey("far"),raw=new Survey("near");
  expect(house.place(near).windows).toBe(7);house.place(mid);house.place(far);house.place(raw,"archive");
  const p=parts(near),n=parts(far),r=parts(raw), glazing=p.filter(x=>x.includes(".observedGlazing"));
  expect(glazing.length).toBe(7);
  expect(glazing.every(n=>n.includes(".w0.4.")||n.includes(".w0.5."))).toBe(true);
  for(const field of ["porchHood","witnessedDoorSurround","chimney","mullion"]){
   expect(p.some(x=>x.includes(field))).toBe(true);
   expect(n.some(x=>x.includes(field))).toBe(false);expect(r.some(x=>x.includes(field))).toBe(false);
  }
  expect(Math.max(...raw.model().meshes.flatMap(m=>Array.from(m.positions).filter((_,i)=>i%3===1)))).toBe(6);
  expect(p.length).toBeGreaterThan(parts(mid).length);
 });
 it("reuses the established streaming owner and separate asset card",async()=>{
  expect(house.card.id).toBe("kondratovo-draft-1580394984");
  expect(await northeastLoads["1580394984"]!()).toBe(house.place);
 });
});
