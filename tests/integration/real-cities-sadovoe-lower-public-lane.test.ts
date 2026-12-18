import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSadovoeLowerPublicLane,sadovoeLowerPublicLaneGeometry as g,sadovoeLowerPublicLaneSource as r} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/sadovoe-lower-public-lane";
describe("three photographed banks of the lower Sadovoe public lane",()=>{
 it("continues the archived asphalt and leaves the street axes, buildings and parking alone",()=>{
  expect(r.source["14816743"][0]?.tile).toBe("15/21491/9903");
  expect(g.areaM2.walk).toBeGreaterThan(32);expect(g.areaM2.apron).toBeGreaterThan(41);
  expect(g.areaM2.soil).toBeGreaterThan(77);expect(g.asphaltSeamM).toBe(0);
  expect(g.newPavingOverlapM2).toBe(0);expect(g.buildingOverlapM2).toBe(0);
  expect(g.existingRoadOrRouteChanged).toBe(false);expect(g.parkingSpots).toBe(0);
  expect(g.curbLengthM.corner).toBeGreaterThan(20);expect(g.curbLengthM.shop).toBeGreaterThan(8);
  expect(g.curbLengthM.turn).toBeGreaterThan(11);
 });
 it("fits all six area and curb families inside just one cell",()=>{
  expect(g.cell).toBe("x3-z-5");
  for(const family of Object.values(g.parts))for(const [x,z] of family.flat()){
   expect(x).toBeGreaterThan(288);expect(x).toBeLessThan(384);
   expect(z).toBeGreaterThan(-480);expect(z).toBeLessThan(-384);
  }
 });
 it("keeps all forms across LOD and reduces dry verge independently",()=>{
  const n=drawSadovoeLowerPublicLane(new Survey("near"),"x3-z-5");
  const m=drawSadovoeLowerPublicLane(new Survey("mid")), byFar=drawSadovoeLowerPublicLane(new Survey("far"));
  expect(n.shrubs).toBe(2);expect(n.triangles).toBe(m.triangles);
  expect(byFar.sections).toBe(n.sections);expect(n.tufts).toBeGreaterThan(m.tufts);
  expect(m.tufts).toBeGreaterThan(75);expect(byFar.tufts).toBe(0);
  expect(drawSadovoeLowerPublicLane(new Survey("near"),"x3-z-4").triangles).toBe(0);
 });
});
