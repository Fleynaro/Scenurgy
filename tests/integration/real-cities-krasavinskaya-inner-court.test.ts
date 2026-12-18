import {describe,expect,it,vi} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSourceBeds,mulyankaOuterCellBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer/geometry";
import {drawKrasavinskayaInnerCourt,krasavinskayaInnerCourtBounds,krasavinskayaInnerCourtEvidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/observed-krasavinskaya-inner-court";
import g from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/observed-krasavinskaya-inner-court/generated.json";
import s from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/observed-krasavinskaya-inner-court/source.json";

const prefix="kondratovo.krasavinskaya.innerCourt.";
describe("Krasavinskaya signed inner courtyard",()=>{
 it("uses the exact three lines plus the west return and meets seven walking contacts",()=>{
  const e=krasavinskayaInnerCourtEvidence;
  expect(s.walks.map(w=>[w.source.index,w.id])).toEqual([[262,"6348440"],[225,"10499967"],[226,"18811718"]]);
  expect(s.lawns.map(q=>q.source.id)).toEqual(["1701898","1701903","1701899","2549942","1884195","3497145"]);
  expect(s.courtReturn.source.index).toBe(234);
  expect(e.pathsM["14653108"]).toBeCloseTo(152.44818,5);
  expect(Object.values(e.pathsM).reduce((a,b)=>a+b)).toBeCloseTo(304.14795,4);
  expect(e.returnCaps).toEqual([[1031.51633,1351.92765],[1031.52074,1334.83951]]);
  expect(Object.values(e.lawnM2).reduce((a,b)=>a+b)).toBeCloseTo(901.5118,4);
  expect(Object.keys(krasavinskayaInnerCourtBounds)).toEqual(["x10-z13","x10-z14","x9-z14"]);
  expect(Object.values(e.joinsM)).toHaveLength(7);
  expect(Math.max(...Object.values(e.joinsM))).toBeLessThan(.001);
  expect(e.noNewAccess).toBe(true);
  expect(Math.max(...Object.values(e.uncoveredAxisM))).toBe(0);
 });
 it.each(["near","mid","far"] as const)("renders signed geometry by local %s cell, not in framing streets",(lod)=>{
  const t=new Survey(lod),spy=vi.spyOn(t,"tri");
  expect(drawKrasavinskayaInnerCourt(new Survey(lod),"x2-z3")).toBe(0);
  for(const [cell,[a,b,A,B]] of Object.entries(krasavinskayaInnerCourtBounds)){
   const [c,d,C,D]=mulyankaOuterCellBounds[cell]!;
   expect(c).toBeLessThanOrEqual(a);expect(d).toBeLessThanOrEqual(b);expect(C).toBeGreaterThanOrEqual(A);expect(D).toBeGreaterThanOrEqual(B);
   drawSourceBeds(t,cell);drawSourceBeds(t,cell,true);
  }
  const lines=spy.mock.calls.filter(t=>t[0].startsWith(prefix));
  expect(lines).toHaveLength(Object.values(g.cells).flatMap(c=>Object.values(c)).reduce((count,faces)=>count+faces.length,0));
  for(const t of lines)for(const p of [t[3],t[4],t[5]]){
   const walk=t[0].startsWith(prefix+"walk-");
   expect(p[1]).toBe(walk?.029:.018);
   expect(t[1]).toBe(walk?"krasavinskayaInnerCourtWalk":"krasavinskayaInnerCourtLawn");
  }
 });
});