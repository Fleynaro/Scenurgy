import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawShkolnayaCourtConnector,shkolnayaCourtConnectorBounds as b,shkolnayaCourtConnectorInfo as info,shkolnayaCourtConnectorSource as source} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/observed-shkolnaya-court-connector";
import {drawShkolnayaObservedGround,shkolnayaObservedGroundMetrics} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/shkolnaya-observed-ground";

describe("The open Shkolnaya courtyard connector",()=>{
 it("takes three genuine map walks and keeps the two original centreline intersections",()=>{
  expect(source.sourceWalks.map(w=>[w.source.id,w.source.index])).toEqual([["10464437",406],["10464438",401],["18775204",405]]);
  expect(info.joins[1]).toEqual(source.sourceWalks[0]!.points[1]);
  expect(info.joins[1]).toEqual(source.sourceWalks[1]!.points[2]);
  expect(info.joins[0]).toEqual([962.091624,1112.375646]);
  expect(info.overlapExistingM2).toBe(0);
  expect(info.jointGapM2).toBe(0);
  expect(shkolnayaObservedGroundMetrics.pavementOverlapM2).toBe(0);
  expect(info.areaM2).toBeGreaterThan(265);
  expect(info.paths["10464437"].lengthM).toBeLessThan(80);
 });
 it("draws the complete outdoor paving once with no movement in LOD or advertised bounds",()=>{
  expect(Object.keys(b).sort()).toEqual(["x10-z11","x9-z11"]);
  for(const lod of ["near","mid","far"] as const){
   let count=0;
   for(const j of Object.keys(b)){
    const s=new Survey(lod),r=drawShkolnayaObservedGround(s,j);
    expect(r.courtConnector).toBeGreaterThan(0);count+=r.courtConnector;
    const c=b[j as keyof typeof b],solo=new Survey(lod);drawShkolnayaCourtConnector(solo,j);
    for(const mesh of solo.model().meshes){
     expect(mesh.stock).toBe("asphalt");
     for(let i=0;i<mesh.positions.length;i+=3){
      expect(mesh.positions[i]!).toBeGreaterThanOrEqual(c[0]!);expect(mesh.positions[i]!).toBeLessThanOrEqual(c[2]!);
      expect(mesh.positions[i+1]!).toBeCloseTo(.054,5);
      expect(mesh.positions[i+2]!).toBeGreaterThanOrEqual(c[1]!);expect(mesh.positions[i+2]!).toBeLessThanOrEqual(c[3]!);
     }
    }
   }
   expect(count).toBe(drawShkolnayaCourtConnector(new Survey(lod)));
  }
 });
});