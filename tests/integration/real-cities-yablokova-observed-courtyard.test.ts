import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawYablokovaCourtyard as draw,yablokovaCourtyardBounds as bounds,yablokovaCourtyardEvidence as evidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/yablokova-observed-courtyard";
import records from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/yablokova-observed-courtyard/courtyard.generated.json";
import {drawShkolnayaObservedGround,shkolnayaObservedGroundBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/shkolnaya-observed-ground";

const tri=(p:number[][])=>Math.abs((p[1]![0]!-p[0]![0]!)*(p[2]![1]!-p[0]![1]!)-(p[1]![1]!-p[0]![1]!)*(p[2]![0]!-p[0]![0]!))/2/1e6;
const measure=(s:Survey)=>s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
describe("Artemyevskaya linked residential court",()=>{
 it("tracks three original footways and selected turf, separate from the photo-fit dressing",()=>{
  expect(evidence.paths.map(p=>p.id)).toEqual(["2253588","14776526","14227592"]);
  expect(evidence.paths.every(p=>p.source.layer==="road"&&p.sha256.length===64)).toBe(true);
  expect(evidence.lawns).toHaveLength(9);
  expect(evidence.observation).toHaveLength(2);
  expect(evidence.metrics.maxProtectedOverlapM2).toBeLessThan(.001);
  const patches=Object.values(records.cells).flatMap(a=>Object.values(a));
  for(const [kind,total] of [["walk",537.56],["turf",1015.229],["dirt",66.835]] as const){
   const area=patches.filter(p=>p.kind===kind).flatMap(p=>p.tris).reduce((n,t)=>n+tri(t),0);
   expect(area).toBeCloseTo(total,1);
  }
  expect(records.fixtures.map(p=>p.kind)).toEqual(["seat","seat","spruce"]);
 });
 it("emits split shape once in two cells, with cheaper Mid/Far",()=>{
  const keys=Object.keys(bounds) as (keyof typeof bounds)[];
  const reports=keys.map(k=>{const s=new Survey("near"),r=draw(s,k);
   const [w,z,e,n]=shkolnayaObservedGroundBounds[k];
   for(const m of s.model().meshes)for(let i=0;i<m.positions.length;i+=3){
    expect(m.positions[i]!).toBeGreaterThanOrEqual(w!);expect(m.positions[i]!).toBeLessThanOrEqual(e!);
    expect(m.positions[i+2]!).toBeGreaterThanOrEqual(z!);expect(m.positions[i+2]!).toBeLessThanOrEqual(n!);
   }
   expect(drawShkolnayaObservedGround(new Survey("near"),k).courtyard).toEqual(r);
   return r;
  });
  expect(keys.sort()).toEqual(["x10-z10","x11-z10"]);
  const near=new Survey("near"),mid=new Survey("mid"),far=new Survey("far"),r=draw(near);
  expect(r).toEqual({triangles:142,placed:3});
  expect(reports.reduce((n,r)=>n+r.triangles,0)).toBe(r.triangles);
  expect(reports.reduce((n,r)=>n+r.placed,0)).toBe(r.placed);
  expect(draw(mid)).toEqual(r);expect(draw(far)).toEqual({triangles:142,placed:0});
  expect(measure(near)).toBeLessThan(800);
  expect(measure(near)).toBeGreaterThan(measure(mid));
  expect(measure(mid)).toBeGreaterThan(measure(far));
 });
});
