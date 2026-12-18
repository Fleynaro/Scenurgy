import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSadovoyeSportWestLink,sadovoyeSportWestLinkBounds,sadovoyeSportWestLinkGeometry as g,sadovoyeSportWestLinkSource as a} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/sadovoye-sport-west-link";
const tri=(s:Survey)=>s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
describe("the south-side public sidewalk to Krasava sports frontage",()=>{
 it("continues the mapped pedestrian reach without duplicating asphalt or the north walk",()=>{
  expect(a.footway).toBe("14227912");
  expect(a.rows["186"].sourceIndex).toBe(186);
  expect(a.rows["873"].sourceIndex).toBe(873);
  expect(a.witnesses).toHaveLength(6);
  expect(g.axisRetained).toBe(true);
  expect(g.routingChanged).toBe(false);
  expect(g.overlapWithOlderWalkM2).toBe(0);
  expect(g.overlapFootwayCarriagewayM2).toBe(0);
  expect(g.overlapPriorCheckerM2).toBe(0);
  expect(g.westErrantWalkAreaM2).toBe(0);
  expect(g.overlapPriorCheckerCurbM).toBe(0);
  expect(g.northSeamDistanceM).toBe(0);
  expect(g.areaM2.walk).toBeGreaterThan(125);
  expect(g.footwayCurbM).toBeGreaterThan(75);
  expect(g.photographedFenceM).toBeGreaterThan(100);
 });
 it("keeps railing and raised curb detail out of distant and overview meshes",()=>{
  const n=new Survey("near"),m=new Survey("mid"),f=new Survey("far"),o=new Survey("near");
  const x=drawSadovoyeSportWestLink(n),y=drawSadovoyeSportWestLink(m),z=drawSadovoyeSportWestLink(f),k=drawSadovoyeSportWestLink(o,undefined,false);
  expect(x.surfaceTriangles).toBe(z.surfaceTriangles);
  expect(x.railSections).toBeGreaterThan(36);
  expect(x.railSections).toBe(y.railSections);
  expect(x.curbSections).toBeGreaterThan(65);
  expect(z.railSections).toBe(0);
  expect(k.curbSections).toBe(0);
  expect(tri(n)).toBeGreaterThan(tri(m));
  expect(tri(m)).toBeGreaterThan(tri(f));
 });
 it("retains the three actual cell memberships",()=>{
  expect(Object.keys(sadovoyeSportWestLinkBounds).sort()).toEqual(["x-2-z1","x-3-z0","x-3-z1"]);
  for(const [cell,data] of Object.entries(g.cells)){
   const [,x,z]=cell.match(/^x(-?\d+)-z(-?\d+)$/)!;
   for(const k of ["walk","apron","lawn"] as const)for(const [a,b] of ((data as Record<string,number[][][]>)[k]??[]).flat()){
    expect(a).toBeGreaterThanOrEqual(+x!*96-.0001);expect(a).toBeLessThanOrEqual(+x!*96+96.0001);
    expect(b).toBeGreaterThanOrEqual(+z!*96-.0001);expect(b).toBeLessThanOrEqual(+z!*96+96.0001);
   }
  }
 });
});