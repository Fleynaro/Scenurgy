import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSuvorovaSouthPublicSidewalk,suvorovaSouthPublicSidewalkGeometry as g} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/suvorova-south-public-sidewalk";
import {drawSuvorovaFrontagesWithCrossing} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/suvorova-retail-crossing";

describe("Witnessed east Suvorova sidewalk after the crossing",()=>{
 it("continues 145 m of the exact archived axis from the existing northern sidewalk",()=>{
  expect(g.walkAxisM).toBeCloseTo(145.177,2);
  expect(g.oldNorthWalkGapM).toBe(0);
  expect(g.gravelForkGapM).toBe(0);
  expect(g.axisUncoveredM).toBe(0);
  expect(g.areasM2.walk).toBeCloseTo(266.510,2);
  expect(g.areasM2.paint).toBeGreaterThan(15);
  expect(g.curbLengthM).toBeGreaterThan(143);
 });
 it("lays each feature once and stays outside the old crosswalk cell",()=>{
  const north=new Survey("near"),south=new Survey("near"),full=new Survey("near"),far=new Survey("far");
  const a=drawSuvorovaSouthPublicSidewalk(north,"x5-z-5"),b=drawSuvorovaSouthPublicSidewalk(south,"x5-z-6");
  const all=drawSuvorovaSouthPublicSidewalk(full);
  for(const key of ["walk","paint","verge","curb","crowns"] as const)expect(a[key]+b[key]).toBe(all[key]);
  expect(all.crowns).toBe(27);
  expect(drawSuvorovaSouthPublicSidewalk(new Survey("near"),"x5-z-4").walk).toBe(0);
  drawSuvorovaSouthPublicSidewalk(far);
  const tris=(s:Survey)=>s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
  expect(tris(full)).toBeGreaterThan(tris(far));
 });
 it("streams the replacement field road and its true sidewalk without duplicating asphalt",()=>{
  const near=new Survey("near");drawSuvorovaFrontagesWithCrossing(near,"x5-z-6");
  const parts=near.model().meshes.flatMap(m=>m.surfaces??[]).map(r=>r.part);
  expect(parts).toContain("suvorova.retailCrossing.9097171.field.x5-z-6");
  expect(parts).toContain("suvorova.southWalk.18357094.walk.x5-z-6");
  expect(parts).not.toContain("suvorovaField.13565979.x5-z-6");
  const far=new Survey("far");drawSuvorovaFrontagesWithCrossing(far,"x5-z-6",true);
  expect(far.model().meshes.flatMap(m=>m.surfaces??[]).some(r=>r.part.includes("southWalk"))).toBe(false);
 });
});
