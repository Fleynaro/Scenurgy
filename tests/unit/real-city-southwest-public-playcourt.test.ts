import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSouthwestObservedPlaycourt as draw,southwestObservedPlaycourtBounds as bounds,southwestObservedPlaycourtEvidence as evidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-streets/observed-south-playcourt";
import data from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-streets/observed-south-playcourt.generated.json";
import roads from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-streets/surfaces.generated.json";
const names=(s:Survey)=>s.model().meshes.flatMap(m=>(m.surfaces??[]).map(p=>p.part));
const sizes=(s:Survey)=>s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
const dot=(a:number[],b:number[],p:number[])=>(b[0]!-a[0]!)*(p[1]!-a[1]!)-(b[1]!-a[1]!)*(p[0]!-a[0]!);
const has=([a,b,c]:number[][],p:number[],eps=0)=>{
 const d=[dot(a!,b!,p),dot(b!,c!,p),dot(c!,a!,p)];return d.every(x=>x>=-eps)||d.every(x=>x<=eps);
};
describe("Observed south Vodoprovodnaya play court",()=>{
 it("binds the archive point and road with two independent streamed cells",()=>{
  expect(evidence.playground.id).toBe("6981965960");expect(evidence.playground.feature).toBe(206);
  expect(evidence.green.id).toBe("2982605");expect(evidence.accessRoad).toBe("10905267");
  expect(Object.keys(bounds)).toEqual(["x6-z9","x7-z9"]);
  const a=new Survey("near"),b=new Survey("near");
  expect(draw(a,"x6-z9")).toBeGreaterThan(0);expect(draw(b,"x7-z9")).toBeGreaterThan(2);
  expect(names(a).some(x=>x.includes(".tube."))).toBe(false);expect(names(b).some(x=>x.includes(".tube.outer"))).toBe(true);
  expect(draw(new Survey("near"),"x8-z9")).toBe(0);
 });
 it("keeps the flat foot approach off the road faces and touches both existing road and play pad",()=>{
  const add=Object.values(data.cells).flatMap(c=>c.approach),p=Object.values(data.cells).flatMap(c=>c.pad),road=roads.cells["x7-z9"].road;
  expect(evidence.padM2).toBeGreaterThan(95);expect(evidence.approachM2).toBeGreaterThan(2);expect(evidence.vergeM2).toBeGreaterThan(300);
  expect(add.flat().some(v=>road.some(t=>has(t,v,.018)))).toBe(true);
  expect(add.flat().some(v=>p.some(t=>has(t,v,.018)))).toBe(true);
  for(const t of add){
   const q=[t.reduce((a,p)=>a+p[0]!,0)/3,t.reduce((a,p)=>a+p[1]!,0)/3];
   expect(road.some(p=>has(p,q))).toBe(false);
  }
 });
 it("drafts readable separate props whose tube, staircase and swings survive reduced lod",()=>{
  const counts=[];
  for(const lod of ["near","mid","far"] as const){
   const s=new Survey(lod);draw(s);const k=names(s);
   expect(k.some(x=>x.endsWith(".tube.darkInner"))).toBe(true);
   expect(k.some(x=>x.endsWith(".tube.rim"))).toBe(true);
   expect(k.some(x=>x.endsWith(".tower.stair1"))).toBe(true);
   expect(k.filter(x=>x.includes(".swings.seat"))).toHaveLength(2);
   expect(s.model().meshes.every(m=>Array.from(m.positions).every(Number.isFinite))).toBe(true);
   counts.push(sizes(s));
  }
  expect(counts[0]!).toBeGreaterThan(counts[1]!);expect(counts[1]!).toBeGreaterThan(counts[2]!);
  expect(counts[0]!).toBeLessThan(1550);
 });
});
