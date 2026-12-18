import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {slobodskaya962 as src,drawSlobodskaya962 as draw} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/lower-slobodskaya-fronts/g1580382994";
import {drawLowerSlobodskayaFront,lowerSlobodskayaFrontBounds,lowerSlobodskayaCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/lower-slobodskaya-fronts";
const names=(q:Survey)=>q.model().meshes.flatMap(m=>m.surfaces??[]).map(r=>r.part).filter(p=>p.startsWith("kondratovo.slob962."));
const area=(t:number[][])=>Math.abs(t.reduce((sum,a,i)=>{const b=t[(i+1)%t.length]!;return sum+a[0]!*b[2]!-b[0]!*a[2]!;},0))/2;
describe("Slobodskaya ochre house with intersecting gables",()=>{
 it("binds two original shells and the visually inferred crest with full roof plan coverage",()=>{
  expect(src.id).toBe("1580382994");expect([src.main.partId,src.aux.partId]).toEqual(["1580395264","6986052080"]);
  expect(src.main.height).toBe(6);expect(src.aux.height).toBe(3);
  expect(src.review.roofObservationsM).toEqual([11.20,11.08]);expect(src.review.crestM).toBeCloseTo(11.14);
  expect(src.roof.reduce((s,t)=>s+area(t),0)).toBeCloseTo(src.main.areaM2,4);
  expect(Math.max(...src.roof.flat().map(p=>p[1]!))).toBeCloseTo(11.14,4);
 });
 it("places only supported frontage additions and preserves strict source heights",()=>{
  const near=new Survey("near"),strict=new Survey("near"),far=new Survey("far"),neighbor=new Survey("near");
  expect(draw(near)?.windows).toBeGreaterThanOrEqual(7);
  expect(draw(strict,undefined,false)?.renderedCrestM).toBe(6);draw(far);draw(neighbor,"x4-z2");
  expect(names(neighbor)).toHaveLength(0);
  expect(names(strict).some(x=>x.includes("Hood")||x.includes(".pane"))).toBe(false);
  expect(names(near).every(n=>!n.includes(".face0.")||!n.includes(".pane"))).toBe(true);
  expect(names(far).some(n=>n.includes(".roof"))).toBe(true);expect(names(far).some(n=>n.includes(".sill"))).toBe(false);
 });
 it("has one registered renderer, its own card and verified-only behavior",()=>{
  const q=new Survey("near"),old=new Survey("near");
  drawLowerSlobodskayaFront(q,"x5-z2",false,true);
  drawLowerSlobodskayaFront(old,"x5-z2",false,false);
  expect(names(q).some(n=>n.includes("1580395264"))).toBe(true);
  expect(names(q).some(n=>n.includes("6986052080"))).toBe(false);
  expect(names(old)).toHaveLength(0);
  expect(lowerSlobodskayaFrontBounds["x5-z2"]![2]).toBeGreaterThan(498.55);
  expect(lowerSlobodskayaCards.filter(c=>c.id.endsWith("1580382994"))).toHaveLength(1);
 });
});
