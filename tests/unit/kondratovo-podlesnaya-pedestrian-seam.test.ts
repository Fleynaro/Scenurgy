import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawPodlesnayaPedestrianSeam,podlesnayaPedestrianSeamSource as src,podlesnayaPedestrianSeamBake as b} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/podlesnaya-pedestrian-seam";
import {greySouthWalkSource as north} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9899/podlesnaya-grey-south-walk";
import {drawNortheastMulyankaOuter,mulyankaOuterCellBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer";
const visible=(s:Survey)=>s.model({}).meshes.flatMap(m=>m.surfaces??[]).map(r=>r.part);

describe("Podlesnaya pedestrian page seam",()=>{
 it("binds two public source lines across the sub-4cm archive page gap without repainting the north",()=>{
  expect(src.seam.sourceNorth).toEqual(north.lines["10465856"].value[0]);
  expect(src.seam.sourceSouth).toEqual(src.lines["5765704"].value[0]);
  expect(src.lines["5765704"].value[1]).toEqual(src.lines["6287136"].value.at(-1));
  expect(src.seam.gapM).toBeCloseTo(.0397,5);
  expect(b.metrics.mainM).toBeCloseTo(50.2601,4);
  expect(b.metrics.branchM).toBeCloseTo(22.5063,4);
  expect(b.metrics.overlapM2).toBe(0);
  expect(src.evidence).toHaveLength(5);
 });
 it("keeps ground resident in its cells without LOD disparity or additional crossing",()=>{
  const counts=["near","mid","far"].map(l=>{
   const s=new Survey(l as "near"|"mid"|"far");drawPodlesnayaPedestrianSeam(s);
   expect(visible(s).some(k=>k.endsWith(".walk"))).toBe(true);
   expect(visible(s).every(k=>!k.includes("crossing"))).toBe(true);
   return s.model({}).meshes.reduce((n,q)=>n+q.indices.length/3,0);
  });
  expect(counts[0]).toBe(counts[1]);expect(counts[1]).toBe(counts[2]);expect(counts[0]).toBeLessThan(140);
  expect(mulyankaOuterCellBounds["x20-z19"]?.[1]).toBeLessThan(1839);
  const a=new Survey("near");drawNortheastMulyankaOuter(a,"x20-z19",false);
  expect(visible(a)).toContain("kondratovo.podlesnayaSeam.ground.x20-z19.walk");
 });
});
