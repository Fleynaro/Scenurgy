import {describe,expect,it,vi} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSourceBeds,mulyankaOuterCellBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer/geometry";
import {drawKrasavinskayaWestWalks,krasavinskayaWestWalkBounds,krasavinskayaWestWalkEvidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/observed-krasavinskaya-west-crosswalks";
import g from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/observed-krasavinskaya-west-crosswalks/generated.json";
import s from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/observed-krasavinskaya-west-crosswalks/source.json";

const prefix="kondratovo.krasavinskaya.westCrossLink.";
describe("Krasavinskaya signed transverse sidewalks",()=>{
 it("continues both native parallel walks on six sides without moving the literal axes",()=>{
  const e=krasavinskayaWestWalkEvidence;
  expect(s.walks.map(w=>[w.source.index,w.id])).toEqual([[247,"2255813"],[248,"6474290"],[249,"10626501"]]);
  expect(s.lawn.source.id).toBe("1133327");
  expect(Object.values(e.pathM).reduce((a,b)=>a+b)).toBeCloseTo(41.03471,4);
  expect(e.lawnM2).toBeCloseTo(124.95439,4);
  expect(Object.values(e.joins).map(j=>j.surfaceGapM)).toEqual([0,0,0,0,0,0]);
  expect(Math.max(...Object.values(e.joins).map(j=>j.axisOffsetM))).toBeCloseTo(.15188,4);
  expect(Object.values(e.uncoveredAxisM)).toEqual([0,0,0]);
  expect(e.noNewAccess).toBe(true);
  for(const {id} of s.walks){
   const joins=e.joins as Record<string,{target:string}>;
   expect(joins[id+"-start"]?.target).toBe("10372808");
   expect(joins[id+"-end"]?.target).toBe("14653110");
  }
 });
 it.each(["near","mid","far"] as const)("renders %s once per exact real game cell, never as roads-only preview",(lod)=>{
  const t=new Survey(lod),spy=vi.spyOn(t,"tri");
  expect(Object.keys(krasavinskayaWestWalkBounds)).toEqual(["x9-z13","x9-z14"]);
  expect(drawKrasavinskayaWestWalks(t,"x8-z13")).toBe(0);
  for(const [cell,[a,b,A,B]] of Object.entries(krasavinskayaWestWalkBounds)){
   const [c,d,C,D]=mulyankaOuterCellBounds[cell]!;
   expect(c).toBeLessThanOrEqual(a);expect(d).toBeLessThanOrEqual(b);expect(C).toBeGreaterThanOrEqual(A);expect(D).toBeGreaterThanOrEqual(B);
   drawSourceBeds(t,cell);drawSourceBeds(t,cell,true);
  }
  const lines=spy.mock.calls.filter(t=>t[0].startsWith(prefix));
  expect(lines).toHaveLength(Object.values(g.cells).flatMap(c=>Object.values(c)).reduce((count,faces)=>count+faces.length,0));
  for(const t of lines)for(const p of [t[3],t[4],t[5]]){
   const walk=t[0].startsWith(prefix+"walk-");
   expect(p[1]).toBe(walk?.029:.018);
   expect(t[1]).toBe(walk?"krasavinskayaWestCrossLink":"krasavinskayaWestLawn");
  }
 });
});