import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawPodlesnayaSurveyCross,podlesnayaSurveyCrossSource as src,podlesnayaSurveyCrossBake as b} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/podlesnaya-surveyed-crossing";
import {podlesnayaPedestrianSeamSource as old} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/podlesnaya-pedestrian-seam";
import {drawNortheastMulyankaOuter,mulyankaOuterCellBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer";
const visible=(s:Survey)=>s.model({}).meshes.flatMap(m=>m.surfaces??[]).map(r=>r.part);

describe("Podlesnaya single-carriageway zebra",()=>{
 it("binds the unchanged arity sources and existing path, and paints only the scanned crossing",()=>{
  const keys=["5128865","17355714","701371","9756574","6287136"] as const;
  for(let i=1;i<keys.length;i++)expect(src.runs[keys[i-1]!].line.at(-1)).toEqual(src.runs[keys[i]!].line[0]);
  expect(src.runs["6287136"].line).toEqual(old.lines["6287136"].value);
  expect(src.carriageway.runs.map(r=>r.ref.id)).toEqual(["16819621","160634"]);
  expect(src.evidence).toHaveLength(4);
  expect(b.metrics.crossM).toBeCloseTo(7.3589,4);
  expect(b.metrics.approachM).toBeCloseTo(11.4489,4);
  expect(b.metrics.barCount).toBe(8);expect(b.metrics.paintM2).toBeCloseTo(8.64,4);
  expect(b.metrics.overlapM2).toBe(0);
 });
 it("joins only the original eastern carriageway at its tiny archive seam",()=>{
  const [south,north]=src.carriageway.runs;
  expect(south!.line.at(-1)).toEqual([1981.5951,1888.5663]);
  expect(north!.line[0]).toEqual([1981.595,1888.606]);
  expect(b.metrics.archiveGapM).toBeCloseTo(.0397,4);
  expect(b.metrics.roadM).toBeCloseTo(98.7083,4);
  expect(b.metrics.roadM2).toBeCloseTo(736.3014,3);
  expect(b.metrics.dividerCount).toBe(7);
  expect(Object.keys(b.bounds).sort()).toEqual(["x20-z18","x20-z19"]);
  expect(b.bounds["x20-z18"][3]).toBe(b.bounds["x20-z19"][1]);
  expect(b.ground["x20-z18"].road).not.toHaveLength(0);
 });
 it("keeps the zebra in its cell and draws the continued surface through all LODs",()=>{
  const counts=["near","mid","far"].map(l=>{
   const s=new Survey(l as "near"|"mid"|"far");drawPodlesnayaSurveyCross(s);
   expect(visible(s).map(k=>k.split(".").at(-1)).sort()).toEqual(["divider","divider","paint","road","road","walk"]);
   return s.model({}).meshes.reduce((n,q)=>n+q.indices.length/3,0);
  });
  expect(counts[0]).toBe(counts[1]);expect(counts[1]).toBe(counts[2]);expect(counts[0]).toBeLessThan(100);
  expect(mulyankaOuterCellBounds["x20-z19"]?.[0]).toBeLessThan(1974);
  const a=new Survey("near");drawNortheastMulyankaOuter(a,"x20-z19",false);
  expect(visible(a)).toContain("kondratovo.podlesnayaSurveyCross.ground.x20-z19.paint");
  const southernCap=new Survey("near");drawNortheastMulyankaOuter(southernCap,"x20-z18",false);
  expect(visible(southernCap)).toContain("kondratovo.podlesnayaSurveyCross.ground.x20-z18.road");
  expect(visible(southernCap)).not.toContain("kondratovo.podlesnayaSurveyCross.ground.x20-z18.paint");
 });
});
