import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawPodlesnayaLongHome,drawPodlesnayaLongSouthGround,drawPodlesnayaLongSouthOverview,podlesnayaLongSouthCards,podlesnayaLongSouthSource as src,podlesnayaLongSouthMetrics as m} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9899/podlesnaya-long-south-front";
import {drawNortheastMulyankaOuter,mulyankaOuterCellBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer";
const visible=(s:Survey)=>s.model({}).meshes.flatMap(m=>m.surfaces??[]).map(r=>r.part);

describe("Podlesnaya original L shaped panel block",()=>{
 it("binds two fragments to one separate owner and keeps exact original border surfaces",()=>{
  expect(podlesnayaLongSouthCards.map(c=>c.id)).toEqual(["perm-kondratovo-archive-105863875"]);
  expect(src.parts.map(q=>q.ref.tile)).toEqual(["15/21493/9900","15/21493/9899"]);
  expect(src.parts.every(q=>q.ref.partId==="105863875")).toBe(true);
  expect(src.seamM).toBeCloseTo(.03966,5);
  expect(m.owner).toBe("x21-z20");
  expect(m.metrics.houseM2).toBeCloseTo(3077.643,3);
  expect(src.grass.ref.id).toBe("2761965");expect(src.walk.ref.id).toBe("2149632");
  expect(m.metrics.walkM).toBeCloseTo(37.5297,4);
  expect(m.metrics.overlapM2).toBe(0);
  expect(m.metrics.grassM2).toBeGreaterThan(580);
  const wing=Object.entries(src.facades).filter(([,f])=>f.profile==="wing-east").map(([i])=>Number(i));
  expect(wing).toEqual([18,20,22,24,26]);expect(src.facades["23"].profile).toBe("wing-return");
  for(const z of Object.values(src.facades)){
   expect(z.stations).toHaveLength(2); expect(Math.min(...z.frontM)).toBeGreaterThan(10);
  }
 });
 it("decimates finishes and retains the measured unseen outline and front edge in streamed models",()=>{
  const counts=["near","mid","far"].map(l=>{
   const s=new Survey(l as "near"|"mid"|"far");expect(drawPodlesnayaLongHome(s)).toBe(1);
   const p=s.model({}).meshes;
   expect(Math.max(...p.flatMap(q=>Array.from(q.positions).filter((_,i)=>i%3===1)))).toBe(27);
   expect(visible(s).some(k=>k.includes(".edge.8.unseenArchiveWall."))).toBe(true);
   expect(visible(s).some(k=>k.endsWith(".edge.37.paintChips"))).toBe(true);
   const v=visible(s);
   expect(v.some(k=>k.includes(".edge.12.unseenArchiveWall."))).toBe(true);
   expect(v.some(k=>k.includes(".edge.26.eastWingConcretePanel."))).toBe(true);
   expect(v.some(k=>k.includes(".edge.26.eastWingObservedGlazedLoggia."))).toBe(l!=="far");
   return p.reduce((n,q)=>n+q.indices.length/3,0);
  });
  console.log("Podlesnaya long east wing triangles by LOD",counts);
  expect(counts[0]).toBeGreaterThan(counts[1]!);
  expect(counts[1]).toBeGreaterThan(counts[2]!);
  // Budget for the whole 3,077 m² building after five more public wall planes.
  expect(counts[0]).toBeLessThan(1950);
  expect(counts[1]).toBeLessThan(1110);
  expect(counts[2]).toBeLessThan(375);
  const full=new Survey("near","far");drawPodlesnayaLongHome(full);
  expect(full.model({}).meshes.reduce((n,q)=>n+q.indices.length/3,0)).toBe(counts[2]);
  const a=new Survey("near");drawNortheastMulyankaOuter(a,"x21-z20",false);
  expect(visible(a).some(k=>k.startsWith("kondratovo.podlesnayaLong.105863875."))).toBe(true);
  expect(mulyankaOuterCellBounds["x21-z20"]?.[3]).toBeGreaterThan(2066);
  const g=new Survey("near");drawPodlesnayaLongSouthGround(g);
  expect(visible(g).filter(k=>k.includes("kondratovo.podlesnayaLong.ground.")).length).toBeGreaterThan(1);
  const ov=new Survey("far");drawPodlesnayaLongSouthOverview(ov);
  expect(visible(ov)).toEqual(["kondratovo.podlesnayaLong.overview.105863875"]);
  expect(Math.max(...ov.model({}).meshes.flatMap(q=>Array.from(q.positions).filter((_,i)=>i%3===1)))).toBeLessThan(.05);
 });
});
