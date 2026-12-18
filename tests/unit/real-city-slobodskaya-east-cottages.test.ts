import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSlobodskayaEastCottages as draw,slobodskayaEastBounds as bounds,slobodskayaEastOwners,slobodskayaEastSource as src} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/slobodskaya-east-cottages";
const lod=(l:"near"|"mid"|"far",unseen=true)=>{const s=new Survey(l);draw(s,undefined,false,unseen);return s.model().meshes};
const names=(l:"near"|"mid"|"far",unseen=true)=>lod(l,unseen).flatMap(m=>m.surfaces??[]).map(s=>s.part);
const roofArea=(t:number[][])=>Math.abs(t.reduce((sum,a,i)=>{const b=t[(i+1)%t.length]!;return sum+a[0]!*b[2]!-b[0]!*a[2]!;},0))/2;
describe("Slobodskaya east public view cottages",()=>{
 it("binds two distinct groups and four exact source parts",()=>{
  expect(slobodskayaEastOwners).toEqual(["1580384734","1580384684"]);
  expect(src.parts.map(p=>[p.index,p.partId,p.height])).toEqual([[931,"1562720933",6],[930,"6986182640",3],[1045,"1562720934",6],[1043,"6986184820",3]]);
  for(const p of src.parts){
   expect(p.roof.reduce((s,t)=>s+roofArea(t),0)).toBeCloseTo(p.planAreaM2,4);
   expect(Math.max(...p.roof.flat().map(a=>a[1]!))).toBeCloseTo(p.height,4);
   expect(p.sourceAreaM2-p.planAreaM2).toBeLessThan(.15);
  }
 });
 it("projects both witnessed fronts onto the main western street-facing walls",()=>{
  for(const p of src.parts.filter(q=>q.index===931||q.index===1045)){
   const a=p.ring[p.front]!,b=p.ring[(p.front+1)%p.ring.length]!;
   const sign=Math.sign(p.ring.reduce((s,u,i)=>{const v=p.ring[(i+1)%p.ring.length]!;return s+u[0]!*v[1]!-u[1]!*v[0]!;},0));
   const len=Math.hypot(b[1]!-a[1]!,b[0]!-a[0]!);
   expect(len).toBeGreaterThan(12);
   expect(sign*(b[1]!-a[1]!)/len).toBeLessThan(-.95);
  }
 });

 it("keeps all extra markers behind the exterior elevation and makes no new network",()=>{
  expect(src.unchangedRoad).toEqual({id:"16017385",lastPublicPoint:[505.881906,54.622709],unconfirmedBarrierIndex:650});
  const n=names("near");expect(n.some(x=>x.endsWith(".garageShutter"))).toBe(true);
  expect(n.filter(x=>x.endsWith(".closedPortal")).length).toEqual(2);
  expect(n.some(x=>/gate|road|car|route/i.test(x))).toBe(false);
  expect(names("near",false).some(v=>v.includes("6986184820"))).toBe(false);
 });
 it("clips to unique cells and spends detail only at the two nearest levels",()=>{
  expect(Object.keys(bounds).sort()).toEqual(["x5-z0","x5-z1"]);
  expect(Object.keys(bounds).reduce((a,k)=>a+draw(new Survey("near"),k),0)).toBe(draw(new Survey("near")));
  expect(names("near").some(x=>x.includes("muntin"))).toBe(true);
  expect(names("mid").some(x=>x.includes("muntin"))).toBe(false);
  expect(names("far").some(x=>x.includes("closedPortal"))).toBe(false);
  expect(names("far").some(x=>x.includes("roof"))).toBe(true);
  expect(lod("near").reduce((n,m)=>n+m.indices.length/3,0)).toBeLessThan(400);
 });
});
