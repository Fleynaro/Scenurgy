import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawPodlesnayaWestBuildings,drawPodlesnayaWestGround,drawPodlesnayaWestOverview,podlesnayaWestCards,podlesnayaWestSource as src,podlesnayaWestBake as m} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9899/podlesnaya-west-residence-public";
import {drawNortheastMulyankaOuter,mulyankaOuterCellBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer";
const visible=(s:Survey)=>s.model({}).meshes.flatMap(m=>m.surfaces??[]).map(r=>r.part);

describe("West Podlesnaya independent surveyed archive owners",()=>{
 it("takes the residential primary wall from the real API crop and retains both original source envelopes",()=>{
  expect(podlesnayaWestCards.map(c=>c.id)).toEqual(["perm-kondratovo-archive-105862297","perm-kondratovo-archive-105889662"]);
  const a=src.houses["105862297"],b=src.houses["105889662"];
  expect(a.ref.index).toBe(1992);expect(a.ref.tile).toBe("15/21493/9899");
  expect(a.faces["15"].stations.map(id=>id.split("_")[0])).toEqual(["1408601298","1408599789"]);
  expect(a.heightM).toBe(27);expect(b.heightM).toBe(12);
  for(const face of Object.values({...a.faces,...b.faces}))expect(Math.min(...face.frontM)).toBeGreaterThan(0);
  expect(m.metrics.houseM2["105862297"]).toBeCloseTo(927.0322,4);
  expect(m.metrics.houseM2["105889662"]).toBeCloseTo(1062.8197,4);
  expect(m.metrics.overlapM2).toBe(0);
  expect(src.walk.ref.id).toBe("1606853");
  expect(m.metrics.walkM).toBeCloseTo(95.7371,4);
  expect(b.entrances).toHaveLength(0);
 });
 it("keeps the third LOD economical and does not synthesize hidden walls",()=>{
  const counts=["near","mid","far"].map(l=>{
   const s=new Survey(l as "near"|"mid"|"far");expect(drawPodlesnayaWestBuildings(s)).toBe(2);
   const p=s.model({}).meshes;
   expect(Math.max(...p.flatMap(q=>Array.from(q.positions).filter((_,i)=>i%3===1)))).toBe(27);
   expect(visible(s).some(k=>k.includes("unverifiedArchiveWall"))).toBe(true);
   if(l==="near")expect(visible(s).some(k=>k.includes("observedCurvedBalconyGlass"))).toBe(true);
   return p.reduce((n,q)=>n+q.indices.length/3,0);
  });
  console.log("Podlesnaya west LOD triangles",counts);
  expect(counts[0]).toBeGreaterThan(counts[1]!);
  expect(counts[1]).toBeGreaterThan(counts[2]!);
  expect(counts[0]).toBeLessThan(2600);
  const a=new Survey("near");drawNortheastMulyankaOuter(a,"x20-z20",false);
  expect(visible(a).some(k=>k.startsWith("kondratovo.podlesnayaWest.105862297."))).toBe(true);
  expect(mulyankaOuterCellBounds["x20-z20"]?.[3]).toBeGreaterThan(2006);
  const s=new Survey("near");drawPodlesnayaWestGround(s);
  expect(visible(s).filter(k=>k.includes("kondratovo.podlesnayaWest.ground.")).length).toBeGreaterThan(1);
  const ov=new Survey("far");drawPodlesnayaWestOverview(ov);
  expect(visible(ov)).toEqual(["kondratovo.podlesnayaWest.overview.105862297","kondratovo.podlesnayaWest.overview.105889662"]);
 });
});
