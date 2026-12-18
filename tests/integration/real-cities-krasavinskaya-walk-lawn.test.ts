import {describe,expect,it,vi} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSourceBeds,mulyankaOuterCellBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer/geometry";
import {drawKrasavinskayaWalkLawn,krasavinskayaWalkLawnBounds,krasavinskayaWalkLawnEvidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/observed-krasavinskaya-walk-lawn";
import g from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/observed-krasavinskaya-walk-lawn/generated.json";
import s from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/observed-krasavinskaya-walk-lawn/source.json";
const cell="x10-z13", prefix="kondratovo.krasavinskaya.southwalk.";
describe("Krasavinskaya signed south continuation and lawns",()=>{
 it("continues the source public-footway pavement without inventing a link at the other cap",()=>{
  const e=krasavinskayaWalkLawnEvidence;
  expect(s.source.id).toBe("18370938");
  expect(s.source.index).toBe(235);
  expect(e.stripM).toBeCloseTo(60.5886,4);
  expect(e.sourceCap).toEqual(s.originalTrace[0]);
  expect(e.receiver).toEqual([1031.5283826547648,1305.22578678181]);
  expect(e.axisClipDiscrepancyM).toBeLessThan(.001);
  expect(e.nativeReceiverGapM).toBe(0);
  expect(e.noNewAccess).toBe(true);
  expect(e.uncoveredAxisM).toBe(0);
  expect(e.southGapM).toBeGreaterThan(6.5);
  expect(Object.keys(e.lawnM2)).toEqual(["2296090","2549934","2549941"]);
  expect(Object.values(e.lawnM2).reduce((a,b)=>a+b)).toBeCloseTo(249.9465,4);
 });
 it.each(["near","mid","far"] as const)("renders signed geometry once in %s, never in the preview roads layer",(lod)=>{
  const d=new Survey(lod),count=drawKrasavinskayaWalkLawn(d,cell);
  expect(count).toBeGreaterThan(12);
  expect(Object.keys(krasavinskayaWalkLawnBounds)).toEqual([cell]);
  const [a,b,A,B]=mulyankaOuterCellBounds[cell]!;
  for(const [x,z,X,Z] of Object.values(krasavinskayaWalkLawnBounds)){
   expect(x).toBeGreaterThanOrEqual(a);expect(z).toBeGreaterThanOrEqual(b);expect(X).toBeLessThanOrEqual(A);expect(Z).toBeLessThanOrEqual(B);
  }
  expect(drawKrasavinskayaWalkLawn(new Survey(lod),"x10-z14")).toBe(0);
  const target=new Survey(lod),spy=vi.spyOn(target,"tri");
  drawSourceBeds(target,cell); drawSourceBeds(target,cell,true);
  const calls=spy.mock.calls.filter(t=>t[0].startsWith(prefix));
  expect(calls).toHaveLength(count);
  expect(calls.filter(t=>t[0].endsWith("south-walk"))).toHaveLength(g.cells[cell]["south-walk"].length);
  for(const t of calls)for(const p of [t[3],t[4],t[5]]){
   expect(p[0]).toBeGreaterThanOrEqual(960);expect(p[0]).toBeLessThanOrEqual(1056);
   expect(p[2]).toBeGreaterThanOrEqual(1248);expect(p[2]).toBeLessThanOrEqual(1344);
   expect(p[1]).toBe(t[0].endsWith("south-walk")?.032:.018);
   expect(t[1]).toBe(t[0].endsWith("south-walk")?"krasavinskayaSourceWalk":"krasavinskayaSourceLawn");
  }
 });
});