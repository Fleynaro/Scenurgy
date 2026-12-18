import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSourceBeds,mulyankaOuterCellBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer/geometry";
import {drawKrasavinskayaConstructionFence,krasavinskayaConstructionFenceEvidence as e,krasavinskayaConstructionFenceBounds as b} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/observed-krasavinskaya-construction-front/fence";

describe("The surveyed west-facing construction frontage fence",()=>{
 it("excludes the conflict with the already-rendered lane without relocating the fence",()=>{
  expect(e.source.index).toBe(484);expect(e.activeLengthM).toBeGreaterThan(85);expect(e.activeLengthM).toBeLessThan(90);
  expect(e.roadClearanceM).toBeGreaterThanOrEqual(.179);
  expect(e.excludedOverlapM).toBeGreaterThan(85);
  expect(drawKrasavinskayaConstructionFence(new Survey("far"))).toBe(0);
  expect(drawKrasavinskayaConstructionFence(new Survey("near","near",true))).toBe(0);
 });
 it("splits on real chunk edges, remains within the advertised bounds, and loads in Models",()=>{
  const keys=Object.keys(b),all=new Survey("near");
  const count=drawKrasavinskayaConstructionFence(all);
  expect(keys.length).toBeGreaterThanOrEqual(2);
  let split=0;
  for(const cell of keys){
   const s=new Survey("near"),integrated=new Survey("near");
   split+=drawKrasavinskayaConstructionFence(s,cell);drawSourceBeds(integrated,cell);
   expect(mulyankaOuterCellBounds[cell]).toBeDefined();
   expect(integrated.model().meshes.flatMap(m=>m.surfaces??[]).some(a=>a.part.includes("constructionFence.484"))).toBe(true);
   const q=b[cell]!;
   for(const m of s.model().meshes)for(let i=0;i<m.positions.length;i+=3){
    expect(m.positions[i]!).toBeGreaterThanOrEqual(q[0]);expect(m.positions[i]!).toBeLessThanOrEqual(q[2]);
    expect(m.positions[i+1]!).toBeGreaterThanOrEqual(-1e-6);expect(m.positions[i+1]!).toBeLessThan(1.9);
    expect(m.positions[i+2]!).toBeGreaterThanOrEqual(q[1]);expect(m.positions[i+2]!).toBeLessThanOrEqual(q[3]);
   }
  }
  expect(split).toBe(count);
 });
});
