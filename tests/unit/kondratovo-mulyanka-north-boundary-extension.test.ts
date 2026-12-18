import {describe,expect,it} from "vitest";
import {measure} from "../../apps/client/gallery/catalog";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthBoundaryArchiveRoads,drawNorthBoundaryArchiveHouses,northBoundaryArchiveCards,northBoundaryArchiveMetrics,northBoundaryArchiveBounds,northBoundaryArchiveSource,northBoundaryArchiveBoxes} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-boundary-extension";
import {drawNortheastMulyankaOuter,mulyankaOuterCellBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer";

const whole=(lod:"near"|"mid"|"far",cell?:string)=>{const s=new Survey(lod);
 const count=drawNorthBoundaryArchiveHouses(s,cell);drawNorthBoundaryArchiveRoads(s,cell);
 return [count,s.model({})] as const;
};
describe("north Mulyanka full surveyed appendices",()=>{
 it("takes all five complete, uncut envelopes in their exact original coordinates beyond the former north edge",()=>{
  expect(northBoundaryArchiveSource.tile).toBe("15/21492/9900");
  expect(northBoundaryArchiveMetrics.houses).toBe(5);
  expect(northBoundaryArchiveCards).toHaveLength(5);
  const oldN=northBoundaryArchiveSource.oldBoundaryNorthM;
  for(const [id,q] of Object.entries(northBoundaryArchiveBoxes)){
   const raw=northBoundaryArchiveSource.build[id as keyof typeof northBoundaryArchiveSource.build];
   expect(raw.height).toBe(3);expect(q.bounds[1]!).toBeLessThan(oldN);expect(q.bounds[3]!).toBeGreaterThan(oldN);
   const p=q.roof.flat();expect(Math.min(...p.map(a=>a[0]!))).toBeCloseTo(q.bounds[0]!,4);
   expect(Math.max(...p.map(a=>a[1]!))).toBeCloseTo(q.bounds[3]!,4);
  }
  expect(northBoundaryArchiveMetrics.roofAreaM2).toBeCloseTo(856.4803,2);
  for(const lod of ["near","mid","far"] as const) {
   const [count,m]=whole(lod);expect(count).toBe(5);
   const top=m.meshes.filter(v=>v.surfaces?.some(r=>r.part.endsWith(".roof")));
   expect(top.length).toBeGreaterThan(0);
   expect(top.every(v=>Array.from(v.positions).filter((_,i)=>i%3===1).every(y=>y===3))).toBe(true);
  }
 });
 it("closes real road contacts only, with no overlapping new geometry or driveway speculation",()=>{
  const m=northBoundaryArchiveMetrics;
  expect(m.contactM.west).toBeGreaterThan(20);expect(m.contactM.east).toBeGreaterThan(35);
  expect(m.junctions).toBe(3);expect(m.duplicateRoadM2).toBe(0);
  expect(m.houseRoadOverlapM2).toBe(0);expect(m.roadAreaM2).toBeCloseTo(1140.8577,2);
  expect(measure(whole("near")[1]).triangles).toBeLessThan(400);
  console.info("Northern extension ground and full shells tris",measure(whole("near")[1]).triangles);
 });
 it("keeps all separate game cells bounded and respects the archive building toggle without hiding roads",()=>{
  const k="x12-z17";const a=mulyankaOuterCellBounds[k]!,b=northBoundaryArchiveBounds[k];
  expect(a[3]).toBeGreaterThanOrEqual(b[3]!);
  const hide=new Survey("near");drawNortheastMulyankaOuter(hide,k,false);
  const off=hide.model({}).meshes.flatMap(m=>m.surfaces??[]).map(r=>r.part);
  expect(off.some(x=>x.includes(".extensionNorth.legacyAccess."))).toBe(true);
  expect(off.some(x=>x.includes(".extensionNorth.1579956143."))).toBe(false);
  const show=new Survey("near");drawNortheastMulyankaOuter(show,k,true);
  expect(show.model({}).meshes.flatMap(m=>m.surfaces??[]).some(a=>a.part.includes(".extensionNorth.1579956143."))).toBe(true);
 });
});
