import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawPodlesnayaEastCrest,podlesnayaEastCrestSource as src,podlesnayaEastCrestBake as b} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9899/podlesnaya-east-crest-walk";
import {drawNortheastMulyankaOuter,mulyankaOuterCellBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer";
const visible=(s:Survey)=>s.model({}).meshes.flatMap(m=>m.surfaces??[]).map(r=>r.part);

describe("Podlesnaya east surveyed outside sidewalk",()=>{
 it("binds two real lines to the independent and explicitly photo-marked connection",()=>{
  expect(src.photoConfirmedJoin.line[0]).toEqual(src.lines["6369227"].value[0]);
  expect(src.photoConfirmedJoin.line[1]).toEqual(src.lines["19200602"].value.at(-1));
  expect(src.photoConfirmedJoin.stations).toHaveLength(2);
  expect(src.lines["6369227"].ref.tile).toBe("15/21493/9900");
  expect(src.lines["19200602"].ref.tile).toBe("15/21493/9899");
  expect(src.photoConfirmedJoin.nearHeadingSpreadDeg).toBeLessThan(2);
  expect(b.metrics.archivedM).toBeCloseTo(80.9487,4);
  expect(b.metrics.photoJoinM).toBeCloseTo(16.104,4);
  expect(b.metrics.totalM).toBeCloseTo(b.metrics.archivedM+b.metrics.photoJoinM,3);
  expect(b.metrics.minBuildingClearanceM).toBeGreaterThan(0);
 });
 it("keeps all LODs lit on the same ground and occupies only verified cells",()=>{
  const counts=["near","mid","far"].map(l=>{
   const s=new Survey(l as "near"|"mid"|"far");drawPodlesnayaEastCrest(s);
   expect(visible(s).some(k=>k.endsWith(".walk"))).toBe(true);
   expect(visible(s).every(k=>!k.includes("crossing")&&!k.includes("fence"))).toBe(true);
   return s.model({}).meshes.reduce((n,q)=>n+q.indices.length/3,0);
  });
  expect(counts[0]).toBe(counts[1]);expect(counts[1]).toBe(counts[2]);expect(counts[0]).toBeLessThan(90);
  expect(mulyankaOuterCellBounds["x22-z20"]?.[3]).toBeGreaterThan(1973);
  const a=new Survey("near");drawNortheastMulyankaOuter(a,"x22-z20",false);
  expect(visible(a)).toContain("kondratovo.podlesnayaEastCrest.ground.x22-z20.walk");
 });
});
