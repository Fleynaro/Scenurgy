import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSuvorovaFrontagesWithCrossing,suvorovaRetailCrossingCells as cells,
 suvorovaRetailCrossingEvidence as evidence,suvorovaRetailCrossingGeometry as g} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/suvorova-retail-crossing";

describe("Surveyed pedestrian crossing on Suvorova opposite the Sadovoe shops",()=>{
 it("ties the unchanged crosswalk and east sidewalk to the narrow rendered road",()=>{
  expect(evidence.archive["9097171"][0]?.source.id).toBe("9097171");
  expect(g.oldAsphaltWidthM).toEqual(11.482);
  expect(g.crossingAsphaltWidthM).toEqual(7.56);
  expect(g.walkAxisM).toBeCloseTo(50.853,2);
  expect(g.eastRoadGapM).toBe(0);
  expect(g.eastWalkGapM).toBe(0);
  expect(g.westApproachGapM).toBe(0);
  expect(g.bands).toEqual(15);
  expect(g.oldSouthWalkGapM).toBeNull();
 });
 it("runs existing frontage plus corrected layers exactly once per affected cell",()=>{
  const a=new Survey("near"),res=drawSuvorovaFrontagesWithCrossing(a);
  const per=cells.map(id=>drawSuvorovaFrontagesWithCrossing(new Survey("near"),id));
  for(const k of ["roadTriangles","walkingTriangles","shoulderTriangles","paintTriangles","curbSections","posts"] as const){
   expect(per.reduce((n,r)=>n+r[k],0)).toEqual(res[k]);
   expect(res[k]).toBeGreaterThan(0);
  }
  expect(res.posts).toBe(2);
  expect(drawSuvorovaFrontagesWithCrossing(new Survey("far"),undefined,true).posts).toBe(0);
  const parts=a.model().meshes.flatMap(m=>m.surfaces??[]).map(r=>r.part);
  expect(parts.some(p=>p.includes("9097171.paint."))).toBe(true);
  for(const id of Object.keys(g.asphaltProfiles.front))
   expect(parts.some(p=>p==="suvorovaFrontage.13565979-11852634."+id)).toBe(false);
 });
});
