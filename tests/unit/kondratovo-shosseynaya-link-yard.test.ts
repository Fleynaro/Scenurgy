import { describe,expect,it } from "vitest";
import { Survey } from "../../asset-packs/real-cities/construction/observed-model";
import { drawShosseynayaLinkYard as draw,shosseynayaLinkYardBounds as bounds,shosseynayaLinkYardEvidence as evidence } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/shosseynaya-stroiteley-link-yard/index";

describe("Shosseynaya-Stroiteley public foot link",()=>{
 it("keeps the original plot, fence and continuous public approach independent",()=>{
  expect(evidence.source.map(s=>s.index)).toEqual([208,229]);
  expect(evidence.connectingWalk).toBe("5921273");
  expect(evidence.parkingAreaM2).toBeGreaterThan(2400);
  expect(evidence.turfAreaM2).toBeGreaterThan(10);
  expect(evidence.panoRefs).toHaveLength(3);
  const a=draw(new Survey("near"));
  expect(a.gates).toBe(1);
  expect(a.fenceRuns).toBeGreaterThanOrEqual(3);
  expect(a.tufts).toBeGreaterThan(4);
  expect(draw(new Survey("near"),"x0-z0")).toEqual({parking:0,turf:0,fenceRuns:0,gates:0,tufts:0});
  expect(Object.keys(bounds).sort()).toEqual(Object.keys(evidence.cells).sort());
 });
 it("keeps the parking apron and light open fence at every LOD",()=>{
  const counts=(["near","mid","far"] as const).map(lod=>{
   const s=new Survey(lod),f=draw(s);
   expect(f.parking).toBeGreaterThan(3);
   expect(f.gates).toBe(1);
   return s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
  });
  expect(counts[0]).toBeLessThan(3500);
  expect(counts[0]!).toBeGreaterThan(counts[1]!);
  expect(counts[1]!).toBeGreaterThan(counts[2]!);
 });
});
