import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawLowerSlobodskayaFront,lowerSlobodskayaFrontBounds,lowerSlobodskayaOwners} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/lower-slobodskaya-fronts";
import {lowerSlobodskayaFenceSource,lowerSlobodskayaFenceBounds,drawLowerSlobodskayaFence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/lower-slobodskaya-fronts/fence";
const tags=(q:Survey)=>q.model().meshes.flatMap(m=>(m.surfaces??[]).map(r=>r.part));
const highest=(s:Survey)=>Math.max(...s.model().meshes.flatMap(m=>Array.from(m.positions).filter((_,k)=>k%3===1)));
const tris=(s:Survey)=>s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
describe("the two lower Slobodskaya frontage roofs, original plots and visible archive fence",()=>{
 it("preserves individual owners and six archive parts, and separates the two panorama roofs from archive height",()=>{
  expect(lowerSlobodskayaOwners.map(o=>o.src.id)).toEqual(["1580383034","1580384164"]);
  expect(lowerSlobodskayaOwners.map(o=>o.src.parts.length)).toEqual([2,4]);
  for(const p of lowerSlobodskayaOwners){
   const a=new Survey("near"),b=new Survey("far"),raw=new Survey("near");
   expect(p.draw(a,p.frame.ownerCell)?.windowBays).toBeGreaterThan(7);
   p.draw(b,p.frame.ownerCell);p.draw(raw,p.frame.ownerCell,false);
   expect(highest(raw)).toBe(6);
   expect(highest(a)).toBeGreaterThan(9.7);
   expect(highest(a)).toBeCloseTo(highest(b),4);
   expect(tris(b)).toBeLessThan(tris(a));
   expect(Object.hasOwn(lowerSlobodskayaFrontBounds,p.frame.ownerCell)).toBe(true);
   for(const g of a.model().meshes)for(let k=0;k<g.positions.length;k+=3){
    expect(g.positions[k]).toBeGreaterThanOrEqual(p.frame.ext[0]-.0002);
    expect(g.positions[k]).toBeLessThanOrEqual(p.frame.ext[2]+.0002);
    expect(g.positions[k+2]).toBeGreaterThanOrEqual(p.frame.ext[1]-.0002);
    expect(g.positions[k+2]).toBeLessThanOrEqual(p.frame.ext[3]+.0002);
   }
  }
 });
 it("draws different verified roof shapes rather than reusing a fixed prefab",()=>{
  const [hip,g]=lowerSlobodskayaOwners,a=new Survey("near"),b=new Survey("near");
  hip.draw(a);g.draw(b);
  expect(tags(a).some(t=>t.endsWith(".hip"))).toBe(true);
  expect(tags(a).some(t=>t.endsWith(".crossGable"))).toBe(true);
  expect(tags(b).some(t=>t.endsWith(".pairedAtticLight"))).toBe(true);
  expect(tags(b).some(t=>t.endsWith(".crossGable"))).toBe(false);
 });
 it("only keeps two distinct observed fence spans and neither a gate nor a driveway",()=>{
  expect(lowerSlobodskayaFenceSource.index).toBe(642);
  expect(lowerSlobodskayaFenceSource.ranges[1].fromM-lowerSlobodskayaFenceSource.ranges[0].toM).toBeGreaterThan(25);
  const a=new Survey("near"),b=new Survey("far");drawLowerSlobodskayaFence(a);drawLowerSlobodskayaFence(b);
  expect(tags(a).some(t=>t.endsWith(".solidBrick"))).toBe(true);
  expect(tags(a).some(t=>t.endsWith(".picket"))).toBe(true);
  expect(tris(b)).toBeLessThan(tris(a));
  for(const c of Object.keys(lowerSlobodskayaFenceBounds)){
   const s=new Survey("near");drawLowerSlobodskayaFront(s,c,false);
   expect(tags(s).every(t=>t.startsWith("kondratovo.lowerSlobodskaya.fence.642"))).toBe(true);
  }
 });
});