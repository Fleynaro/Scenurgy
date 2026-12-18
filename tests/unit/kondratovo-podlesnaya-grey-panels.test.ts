import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawGreyPanelHomes,drawGreyPanelGround,drawGreyPanelOverview,greyPanelCards,greyPanelSource as src,greyPanelBake as m} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9899/podlesnaya-paired-grey-west";
import {drawNortheastMulyankaOuter,mulyankaOuterCellBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer";
const visible=(s:Survey)=>s.model({}).meshes.flatMap(m=>m.surfaces??[]).map(r=>r.part);

describe("Podlesnaya separate grey panel houses",()=>{
 it("binds two local API crops per house to the exact original facade and trims only the city overlap",()=>{
  expect(greyPanelCards.map(c=>c.id)).toEqual(["perm-kondratovo-archive-1594678536","perm-kondratovo-archive-1594678426"]);
  const a=src.houses["1594678536"],b=src.houses["1594678426"];
  expect(a.ref.index).toBe(1988);expect(b.ref.index).toBe(1971);
  expect(a.faces["3"].stations.map(id=>id.split("_")[0])).toEqual(["1408607198","1408606473"]);
  expect(b.faces["2"].stations.map(id=>id.split("_")[0])).toEqual(["1408607198","1408606473"]);
  expect(a.heightM).toBe(27);expect(b.heightM).toBe(27);
  expect(m.metrics.houseM2["1594678536"]).toBeCloseTo(639.5359,4);
  expect(m.metrics.houseM2["1594678426"]).toBeCloseTo(607.8335,4);
  expect(m.metrics.joinedRoofOverlapRemovedM2).toBeCloseTo(1.05821,5);
  expect(m.owners["1594678536"].cell).toBe("x21-z20");expect(m.owners["1594678426"].cell).toBe("x20-z21");
  expect(src.walk.ref.id).toBe("14694112");expect(m.metrics.walkM).toBeCloseTo(102.8614,4);
  expect(src.green.ref.id).toBe("14373167");expect(m.metrics.grassM2).toBeGreaterThan(1099);
 });
 it("shows near panel detail, preserves unverified solids, and provides a cheap overview",()=>{
  const counts=["near","mid","far"].map(l=>{
   const s=new Survey(l as "near"|"mid"|"far");expect(drawGreyPanelHomes(s)).toBe(2);
   const p=s.model({}).meshes;
   expect(Math.max(...p.flatMap(q=>Array.from(q.positions).filter((_,i)=>i%3===1)))).toBe(27);
   expect(visible(s).some(k=>k.includes("unverifiedArchiveWall"))).toBe(true);
   if(l==="near")expect(visible(s).some(k=>k.includes("observedSlabLoggiaGlazing"))).toBe(true);
   return p.reduce((n,q)=>n+q.indices.length/3,0);
  });
  console.log("Podlesnaya grey panels LOD triangles",counts);
  expect(counts[0]).toBeGreaterThan(counts[1]!);
  expect(counts[1]).toBeGreaterThan(counts[2]!);
  expect(counts[0]).toBeLessThan(1600);
  expect(counts[2]).toBeLessThan(100);
  const a=new Survey("near");drawNortheastMulyankaOuter(a,"x21-z20",false);
  expect(visible(a).some(k=>k.startsWith("kondratovo.podlesnayaGrey.1594678536."))).toBe(true);
  expect(visible(a).some(k=>k.startsWith("kondratovo.podlesnayaGrey.1594678426."))).toBe(false);
  expect(mulyankaOuterCellBounds["x20-z21"]?.[3]).toBeGreaterThan(2057);
  const g=new Survey("near");drawGreyPanelGround(g);
  expect(visible(g).filter(k=>k.includes("kondratovo.podlesnayaGrey.ground.")).length).toBeGreaterThan(2);
  const ov=new Survey("far");drawGreyPanelOverview(ov);
  expect(visible(ov)).toEqual(["kondratovo.podlesnayaGrey.overview.1594678426","kondratovo.podlesnayaGrey.overview.1594678536"]);
 });
});
