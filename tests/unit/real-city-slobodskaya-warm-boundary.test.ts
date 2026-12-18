import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {slobodskayaBrickRowBounds,drawSlobodskayaBrickRow} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/slobodskaya-terraced-brick-row";
import {slobodskayaWarmBoundary as src,drawSlobodskayaWarmBoundary as draw,slobodskayaWarmBoundaryBounds as bounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/slobodskaya-terraced-brick-row/warm-boundary";
const names=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces??[]).map(r=>r.part).filter(p=>p.startsWith("kondratovo.slobWarmFence."));
describe("Observed exterior brick boundary on lower Slobodskaya",()=>{
 it("binds two public observations to the archived fence, without resurfacing the road",()=>{
  expect(src.fenceIndex).toBe(653);expect(src.roadId).toBe("16017385");
  expect(src.sourceSpanM).toBeCloseTo(76.61,1);expect(src.observations).toHaveLength(2);
  expect(src.ranges).toHaveLength(9);
  expect(Number(src.ranges.at(-1)?.[1])-Number(src.ranges[0]?.[0])).toBeCloseTo(22.48);
  expect(src.publicApron.areaM2).toBeGreaterThan(13);
  expect(src.publicApron.roadOverlapM2).toBe(0);
  expect(src.publicApron.fenceOverlapM2).toBe(0);
 });
 it("has one owner for each panel and pier, with visible bounds in both cells",()=>{
  const keys=Object.keys(bounds),all=new Survey("near");
  expect(keys.sort()).toEqual(["x5-z0","x5-z1"]);
  const total=draw(all);
  expect(total).toEqual({panels:9,pillars:10});
  const per=keys.map(k=>[k,draw(new Survey("near"),k)] as const);
  expect(per.reduce((n,[,t])=>n+t.panels,0)).toEqual(total.panels);
  expect(per.reduce((n,[,t])=>n+t.pillars,0)).toEqual(total.pillars);
  for(const k of keys)expect(slobodskayaBrickRowBounds[k]![2]).toBeGreaterThanOrEqual(bounds[k]![2]);
 });
 it("draws static outside paving only, and keeps no access metadata or duplicate archived geometry",()=>{
  const raw=new Survey("near"),near=new Survey("near"),far=new Survey("far");
  drawSlobodskayaBrickRow(raw,undefined,false,false);
  drawSlobodskayaBrickRow(near,undefined,false,true,false);
  draw(far);
  expect(names(near).some(r=>r.includes("externalPaverApron"))).toBe(true);
  expect(names(near).some(r=>r.includes(".rib"))).toBe(true);
  expect(names(far).some(r=>r.includes(".rib"))).toBe(false);
  expect(names(raw)).toHaveLength(0);
  expect(names(near).some(r=>/gate|access|entry|player|route|door/i.test(r))).toBe(false);
 });
});
