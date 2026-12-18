import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSadovoeSouthFootwayJoin,sadovoeSouthFootwayBounds,sadovoeSouthFootwaySource as a,sadovoeSouthFootwayGeometry as g} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/streets/sadovoe-south-footway-join";
describe("archival Sadovoe south pedestrian continuity",()=>{
 it("joins the exact two source nodes without routing or overlapping previously rendered gravel",()=>{
  expect(a.footways).toEqual(["13658757","13658870"]);
  expect(a.attachedBetween).toEqual(["14913098","19391054"]);
  expect(a.streetReceipts["13658757"].index).toBe(308);
  expect(a.streetReceipts["13658870"].index).toBe(303);
  expect(g.publicArchiveNodesTouch).toBe(true);
  expect(g.vehicleAxisChanged).toBe(false);
  expect(g.retainedUncertainTail).toBe(false);
  expect(g.westSourceMeet).toEqual(a.streetReceipts["14913098"].l[0]![0]);
  expect(g.eastSourceMeet).toEqual(a.streetReceipts["19391054"].l[0]![0]);
  expect(g.overlapWalkOnOldRoadM2).toBe(0);
  expect(g.overlapWalkOnOldWalkM2).toBe(0);
  expect(g.overlapPriorGravelM2).toBe(0);
  expect(g.uncoveredLegacyGravelGapM).toBe(0);
  expect(g.axisLengthM).toBeGreaterThan(84);
  expect(g.areaM2.walk).toBeGreaterThan(130);
 });
 it("keeps the continuous path and gravel base at all LODs, aggregate only close",()=>{
  const n=drawSadovoeSouthFootwayJoin(new Survey("near"));
  const m=drawSadovoeSouthFootwayJoin(new Survey("mid"));
  const f=drawSadovoeSouthFootwayJoin(new Survey("far"));
  const o=drawSadovoeSouthFootwayJoin(new Survey("near"),undefined,false);
  expect(f.surfaceTriangles).toBe(n.surfaceTriangles);
  expect(n.aggregateGrains).toBeGreaterThan(500);
  expect(n.aggregateGrains).toBeGreaterThan(m.aggregateGrains);
  expect(f.aggregateGrains).toBe(0);
  expect(o.aggregateGrains).toBe(0);
 });
 it("stores geometry only in ownership cells that intersect the two archive ribbons",()=>{
  expect(Object.keys(sadovoeSouthFootwayBounds).sort()).toEqual(["x-2-z-3","x-2-z-4"]);
  for(const [cell,data] of Object.entries(g.cells)){
   const [,x,z]=cell.match(/^x(-?\d+)-z(-?\d+)$/)!;
   for(const k of ["walk","gravel"] as const)for(const [a,b] of ((data as Record<string,number[][][]>)[k]??[]).flat()){
    expect(a).toBeGreaterThanOrEqual(+x!*96-.0001);expect(a).toBeLessThanOrEqual(+x!*96+96.0001);
    expect(b).toBeGreaterThanOrEqual(+z!*96-.0001);expect(b).toBeLessThanOrEqual(+z!*96+96.0001);
   }
  }
 });
});