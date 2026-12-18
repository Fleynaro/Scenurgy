import {describe,expect,it} from "vitest";
import {measure} from "../../apps/client/gallery/catalog";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthCorridorRoads,drawNorthCorridorHouses,northCorridorCards,northCorridorBounds,northCorridorHouses,northCorridorMetrics,northCorridorSource,northBoundaryArchiveSource} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-boundary-extension";
import {drawNortheastMulyankaOuter,mulyankaOuterCellBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer";

import {nifantovaConnectorEvidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-nifantova-connector";

describe("north Mulyanka source corridor",()=>{
 it("continues both previous caps through original shared vertices without duplicated paving",()=>{
  const {roads,junctions}=northCorridorSource;
  expect(roads["10721896"].vertices[0]).toEqual(northBoundaryArchiveSource.roads["10721896"].vertices.at(-1));
  expect(roads["3691711"].vertices.at(-1)).toEqual(northBoundaryArchiveSource.roads["3691711"].vertices[0]);
  for(const {a,b,at} of junctions){
   expect(roads[a as keyof typeof roads].vertices).toContainEqual(at);
   expect(roads[b as keyof typeof roads].vertices).toContainEqual(at);
  }
  expect(northCorridorMetrics.routeLengthM).toBeCloseTo(714.56,2);
  expect(roads["7678982"].vertices[0]).toEqual(northCorridorSource.southernCap.cap);
  expect(northCorridorSource.southernCap.cap).toEqual(nifantovaConnectorEvidence.sources.at(-1)?.axis.at(-1));
  expect(northCorridorSource.southernCap.appendedLengthM).toBeCloseTo(148.026,3);
  expect(northCorridorMetrics.contactM.southernConnector).toBeGreaterThan(6.49);
  expect(junctions).toContainEqual({a:"10721896",b:"6598895",at:[1124.6189,1784.1302]});
  expect(roads["6598895"].vertices).toHaveLength(11);
  // Preserve the north and south surveyed caps. Another apparent route lies
  // outside source coverage, so neither local end is extended toward it.
  expect(roads["6598895"].vertices[0]).toEqual([1112.2554,1747.918]);
  expect(roads["6598895"].vertices.at(-1)).toEqual([1149.0818,1806.9806]);
  expect(northCorridorMetrics.duplicateRoadM2).toBe(0);
  expect(northCorridorMetrics.houseRoadOverlapM2).toBe(0);
  expect(Math.min(...Object.values(northCorridorMetrics.contactM))).toBeGreaterThan(4.5);
 });
 it("places thirty-two independently owned archival groups and retains both parts of 4126255292",()=>{
  expect(northCorridorCards).toHaveLength(32);
  expect(northCorridorMetrics.parts).toBe(33);
  const owners=northCorridorSource.build;
  expect(owners["4126255292"]).toHaveLength(2);
  expect(owners).not.toHaveProperty("4803899396"); // Footprint exists, height is absent.
  expect(owners["6457485892"][0]!.height).toBe(6);
  expect(owners["3905193190"][0]!.height).toBe(3);
  expect(owners["6798539734"][0]!.height).toBe(6);
  expect(northCorridorHouses["4126255292"].roofs).toHaveLength(2);
  expect(northCorridorMetrics.roofAreaM2).toBeCloseTo(2807.0937,2);
  for(const [id,q] of Object.entries(northCorridorHouses)){
   const unique=Object.keys(northCorridorBounds).filter(k=>k===q.cell);
   expect(unique).toHaveLength(1);
   const triangles=q.roofs.flat(2);
   expect(Math.min(...triangles.map(a=>a[0]!))).toBeCloseTo(q.bounds[0]!,4);
   expect(Math.max(...triangles.map(a=>a[1]!))).toBeCloseTo(q.bounds[3]!,4);
   expect(owners[id as keyof typeof owners].every(p=>p.height>=3&&p.height<=6)).toBe(true);
  }
  const counts=["near","mid","far"].map(lod=>{
   const s=new Survey(lod as "near"|"mid"|"far");
   expect(drawNorthCorridorHouses(s)).toBe(32);
   drawNorthCorridorRoads(s);
   return measure(s.model({})).triangles;
  });
  expect(counts[0]).toBe(counts[1]);
  expect(counts[0]!-counts[2]!).toBe(2); // Near/Mid retain the photographed attic trim.
  expect(counts[0]).toBeLessThan(1100);
  console.info("Northern corridor triangles including the observed upper gable:",counts[0]);
 });
 it("streams both sides of each owned cell and only hides archive houses",()=>{
  for(const [k,b] of Object.entries(northCorridorBounds)){
   const outer=mulyankaOuterCellBounds[k]!;
   expect(outer[0]).toBeLessThanOrEqual(b[0]!);
   expect(outer[1]).toBeLessThanOrEqual(b[1]!);
   expect(outer[2]).toBeGreaterThanOrEqual(b[2]!);
   expect(outer[3]).toBeGreaterThanOrEqual(b[3]!);
  }
  const cell=northCorridorHouses["4126255292"].cell;
  const tags=(visible:boolean)=>{
   const s=new Survey("near");drawNortheastMulyankaOuter(s,cell,visible);
   return s.model({}).meshes.flatMap(m=>m.surfaces??[]).map(r=>r.part);
  };
  expect(tags(true).some(t=>t.includes(".northCorridor.4126255292."))).toBe(true);
  expect(tags(false).some(t=>t.includes(".northCorridor.4126255292."))).toBe(false);
  expect(tags(false).some(t=>t.includes(".northCorridor.road."))).toBe(true);
 });
});
