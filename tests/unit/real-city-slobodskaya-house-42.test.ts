import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {house,slobodskaya42Roof as src} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/rough-ne/1580394794";
import {northeastLoads} from "../../asset-packs/real-cities/perm/kondratovo/rough-ne";
const area=(t:number[][])=>Math.abs(t.reduce((sum,a,i)=>{const b=t[(i+1)%t.length]!;return sum+a[0]!*b[2]!-b[0]!*a[2]!;},0))/2;
const parts=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces??[]).map(r=>r.part);
describe("Slobodskaya 42 roof-only evidence and upper street exterior",()=>{
 it("binds the observed compound cap to all ten original contour corners",()=>{
  expect(src.id).toBe("1580394794");
  const ring=house.source.parts[0]!.polys[0]!.rings[0]!;
  expect(src.borders).toHaveLength(10);
  for(const [i,p] of ring.entries()){
   const q=src.borders[i]![0]!;expect(q[0]).toBeCloseTo(p[0]/100,5);expect(q[2]).toBeCloseTo(p[1]/100,5);
  }
  expect(src.roof.reduce((s,t)=>s+area(t),0)).toBeCloseTo(293.5181,4);
  expect(src.crestEstimateM).toBeCloseTo(12.92,4);
 });
 it("does not mistake the lower occluded API crop for visible openings",()=>{
  const near=new Survey("near"),mid=new Survey("mid"),far=new Survey("far"),raw=new Survey("near");
  const f=house.place(near);house.place(mid);house.place(far);house.place(raw,"archive");
  expect(f.windows).toBe(4);expect(f.doors).toBe(0);
  const a=parts(near),b=parts(far),r=parts(raw),upper=a.filter(n=>n.includes("witnessedUpperGlazing"));
  expect(upper).toHaveLength(4);expect(upper.every(n=>/\.w0\.[078]\./.test(n))).toBe(true);
  expect(r.some(n=>n.includes("witnessedDormer")||n.includes("chimney"))).toBe(false);
  expect(b.some(n=>n.includes("witnessedDormer"))).toBe(true);expect(b.some(n=>n.includes("witnessedUpperGlazing"))).toBe(false);
  expect(a.length).toBeGreaterThan(parts(mid).length);
 });
 it("keeps the previous one-owner registration and card",async()=>{
  expect(house.card.id).toBe("kondratovo-draft-1580394794");
  expect(await northeastLoads[src.id]!()).toBe(house.place);
 });
});
