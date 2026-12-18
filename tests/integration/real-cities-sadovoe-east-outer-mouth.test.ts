import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSadovoeEastOuterMouth,sadovoeEastOuterMouthCells as cells,
 sadovoeEastOuterMouthEvidence as evidence,sadovoeEastOuterMouthGeometry as geometry} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/sadovoe-east-outer-mouth";

describe("The east public mouth of Sadovoe",()=>{
 it("continues only the actual shared source node and ends the observed rough verge",()=>{
  expect(geometry.returnedLaneM).toBeGreaterThan(16);
  expect(geometry.returnedLaneM).toBeLessThan(18);
  expect(geometry.walkSourceM).toBeGreaterThan(23);
  expect(geometry.walkSourceM).toBeLessThan(25);
  expect(geometry.junctionGapM).toEqual(0);
  expect(geometry.oldCourtGapM).toEqual(0);
  expect(geometry.areasM2.road).toBeGreaterThan(65);
  expect(geometry.areasM2.grass).toBeGreaterThan(30);
  expect(geometry.areasM2.dirt).toBeGreaterThan(18);
  expect(evidence.reconstructionDate).toBe("2025-09-15");
  expect(evidence.contextOnly.every(x=>!evidence.stations.includes(x))).toBe(true);
 });
 it("assigns each authored strip to one game cell",()=>{
  const full=drawSadovoeEastOuterMouth(new Survey("near"));
  const pieces=cells.map(id=>drawSadovoeEastOuterMouth(new Survey("near"),id));
  for(const key of ["road","grass","dirt","sections","gardenMasses"] as const){
   expect(pieces.reduce((a,p)=>a+p[key],0)).toEqual(full[key]);
   expect(full[key]).toBeGreaterThan(0);
  }
  expect(drawSadovoeEastOuterMouth(new Survey("near"),"x0-z0")).toEqual({road:0,grass:0,dirt:0,sections:0,gardenMasses:0});
 });
 it("reduces foliage complexity at Far without turning dirt into a sidewalk",()=>{
  const near=new Survey("near"), far=new Survey("far");
  expect(drawSadovoeEastOuterMouth(near)).toEqual(drawSadovoeEastOuterMouth(far));
  const size=(s:Survey)=>s.model().meshes.reduce((n,m)=>n+m.indices.length,0);
  expect(size(near)).toBeGreaterThan(size(far));
  const semantics=near.model().meshes.flatMap(m=>m.surfaces??[]).map(r=>r.part).filter(id=>id.startsWith("sadovoe.eastOuter"));
  expect(semantics.some(p=>p.includes(".dirt."))).toBe(true);
  expect(semantics.some(p=>p.includes("walk"))).toBe(false);
 });
});
