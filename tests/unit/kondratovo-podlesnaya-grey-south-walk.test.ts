import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawGreySouthWalk,greySouthWalkSource as src,greySouthWalkBake as b} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9899/podlesnaya-grey-south-walk";
import {greyPanelSource as next} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9899/podlesnaya-paired-grey-west";
import {drawNortheastMulyankaOuter,mulyankaOuterCellBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer";
const visible=(s:Survey)=>s.model({}).meshes.flatMap(m=>m.surfaces??[]).map(r=>r.part);

describe("Podlesnaya source-connected pedestrian approach",()=>{
 it("continues the real source lines and published pavement without overlap",()=>{
  expect(src.lines["10465856"].value).toHaveLength(2);
  expect(src.lines["10465856"].value.at(-1)).toEqual(src.lines["14694112"].value.at(-1));
  expect(src.lines["14694112"].value[0]).toEqual(src.seam);
  expect(next.walk.line.at(-1)).toEqual(src.seam);
  expect(b.metrics.walkM).toBeCloseTo(67.0287,4);
  expect(b.metrics.walkM2).toBeCloseTo(134.0574,4);
  expect(b.metrics.pavementOverlapM2).toBe(0);
  expect(b.metrics.greenOverlapM2).toBe(0);
  expect(src.evidence).toHaveLength(4);
 });
 it("streams the same compact sidewalk at all distances without leaking into other cells",()=>{
  const counts=["near","mid","far"].map(l=>{
   const s=new Survey(l as "near"|"mid"|"far");drawGreySouthWalk(s);
   expect(visible(s).some(k=>k.endsWith(".walk"))).toBe(true);
   return s.model({}).meshes.reduce((n,q)=>n+q.indices.length/3,0);
  });
  expect(counts[0]).toBe(counts[1]);expect(counts[1]).toBe(counts[2]);expect(counts[0]).toBeLessThan(140);
  expect(mulyankaOuterCellBounds["x20-z19"]?.[1]).toBeLessThan(1889);
  const a=new Survey("near");drawNortheastMulyankaOuter(a,"x20-z19",false);
  expect(visible(a)).toContain("kondratovo.podlesnayaGreySouth.ground.x20-z19.walk");
  const x=new Survey("near");drawGreySouthWalk(x,"x19-z18");expect(visible(x)).toEqual([]);
 });
});
