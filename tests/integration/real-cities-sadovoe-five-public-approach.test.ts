import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSadovoeFivePublicApproach,sadovoeFivePublicApproachGeometry as g,sadovoeFivePublicApproachSource as r} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/sadovoe-five-public-approach";
const faces=(s:Survey,key:string)=>s.model().meshes.flatMap(m=>(m.surfaces??[]).filter(f=>f.part.includes(key)).flatMap(f=>Array.from(m.indices.subarray(f.firstIndex,f.firstIndex+f.indexCount)).map(i=>m.positions[i*3+1]!)));
describe("the public ramp and exposed approach at Sadovoe no. 5",()=>{
 it("ties the two observed approach strips into exact existing routes without overwriting other owners",()=>{
  expect(g.areasM2.road).toBeGreaterThan(24);expect(g.areasM2.walk).toBeGreaterThan(28);expect(g.areasM2.lawn).toBeGreaterThan(58);
  expect(g.existingSurfaceOverlapM2).toBe(0);expect(g.buildingOverlapM2).toBe(0);
  expect(g.rampFootprintOverlapM2).toBe(0);expect(g.rampLaneOverlapM2).toBe(0);
  expect(g.northApronRoadSeamM).toBe(0);expect(g.rampLandingContactM).toBe(0);expect(g.rampFootwalkContactM).toBeLessThan(.02);
  expect(r.publicForecourt.entry).toBe("2216697");
  expect(g.roadOrRoutingChanged).toBe(false);
 });
 it("keeps the fixed model landing elevation and slope with a single cell owner",()=>{
  const n=new Survey("near"),f=new Survey("far");
  const x=drawSadovoeFivePublicApproach(n),y=drawSadovoeFivePublicApproach(f);
  expect(x.ramps).toBe(1);expect(y.ramps).toBe(1);expect(x.trees).toBe(3);
  const a=faces(n,"publicApproach.ramp.tread");
  expect(Math.min(...a)).toBeCloseTo(r.publicForecourt.lowerDeck,4);
  expect(Math.max(...a)).toBeCloseTo(r.publicForecourt.upperDeck,4);
  expect(faces(n,"publicApproach.ramp.mid").length).toBeGreaterThan(0);
  expect(faces(f,"publicApproach.ramp.mid")).toHaveLength(0);
  expect(faces(n,"publicApproach.portal.fasciaRib").length).toBeGreaterThan(200);
  expect(faces(f,"publicApproach.portal.fasciaRib")).toHaveLength(0);
  expect(faces(f,"publicApproach.portal.fascia").length).toBeGreaterThan(0);
  expect(drawSadovoeFivePublicApproach(new Survey("near"),"x3-z-5").ramps).toBe(0);
 });
 it("clips surfaces and leaves the archive spillover untouched",()=>{
  expect(Object.keys(g.cells)).toEqual(["x2-z-5","x3-z-5"]);
  for(const [id,p] of Object.entries(g.cells))for(const kind of ["road","walk","lawn"] as const)for(const [x,z] of (((p as Record<string,number[][][]>)[kind])??[]).flat()){
    expect(x).toBeGreaterThanOrEqual(id==="x2-z-5"?191.99999:287.99999);
    expect(x).toBeLessThanOrEqual(id==="x2-z-5"?288.00001:384.00001);
    expect(z).toBeGreaterThanOrEqual(-480.00001);expect(z).toBeLessThanOrEqual(-383.99999);
  }
 });
});
