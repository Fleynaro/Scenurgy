import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawShkolnayaCourtSpine,shkolnayaCourtSpineBounds as b,shkolnayaCourtSpineMetrics as m,shkolnayaCourtSpineSource as source} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/observed-shkolnaya-court-spine";
import {shkolnayaNorthwestLaneSource} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/observed-shkolnaya-northwest-lane";
import {drawShkolnayaObservedGround,shkolnayaObservedGroundMetrics} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/shkolnaya-observed-ground";

describe("The surveyed Shkolnaya court spine",()=>{
 it("continues the same centreline only until a genuine archived footway joint",()=>{
  expect([source.road.source.id,source.road.source.index]).toEqual(["2295011",318]);
  expect(source.road.points.slice(0,2)).toEqual(shkolnayaNorthwestLaneSource.lane.points);
  expect(source.road.points.slice(1)).toEqual(shkolnayaNorthwestLaneSource.untouchedContinuation.slice(0,5));
  expect(source.road.points.at(-1)).toEqual(source.walks[0]!.points[5]);
  expect(source.remainingOuterTail[0]).toEqual(m.observedStitch);
  expect(source.remainingOuterTail[1]).toEqual([1038.48302,1161.25565]);
  expect(m.attachedToOldRoad).toBe(true);
  expect(m.addedRoadAxisM).toBeCloseTo(34.733,3);
  expect(m.driveAreaM2).toBeGreaterThan(180);
  // One-millimetre bake precision allows only a sub-10-cm-square edge sliver.
  expect(m.occupiedOverlapM2).toBeLessThan(.001);
  expect(shkolnayaObservedGroundMetrics.pavementOverlapM2).toBe(0);
 });
 it("keeps the complete original footway axes and three source grass IDs",()=>{
  expect(source.walks.map(w=>[w.source.id,w.source.index])).toEqual([["14616863",423],["18820796",417],["2137910",419]]);
  expect(source.walks[1]!.points.at(-1)).toEqual(source.walks[2]!.points[1]);
  expect(m.walks["14616863"].clippedAxisM).toBeCloseTo(120.1491,4);
  expect(Object.keys(m.verges)).toEqual(["1133310","1884186","2549938"]);
  expect(Object.values(m.verges).reduce((a,c)=>a+c,0)).toBeGreaterThan(215);
 });
 it("streams both cells exactly once, with bounded plan geometry on every LOD",()=>{
  expect(Object.keys(b)).toEqual(["x10-z11","x10-z12"]);
  for(const lod of ["near","mid","far"] as const){
   let road=0,walk=0,verge=0;
   for(const cell of Object.keys(b)){
    const s=new Survey(lod),report=drawShkolnayaObservedGround(s,cell),r=report.courtSpine;
    road+=r.road;walk+=r.walk;verge+=r.verge;
    const c=b[cell as keyof typeof b],solo=new Survey(lod);drawShkolnayaCourtSpine(solo,cell);
    for(const mesh of solo.model().meshes){
     expect(["asphalt","turf"]).toContain(mesh.stock);
     for(const a of mesh.surfaces??[])expect(a.part).not.toMatch(/entrance|access|parking|door/i);
     for(let i=0;i<mesh.positions.length;i+=3){
      expect(mesh.positions[i]!).toBeGreaterThanOrEqual(c[0]!);expect(mesh.positions[i]!).toBeLessThanOrEqual(c[2]!);
      expect(mesh.positions[i+1]!).toBeCloseTo(mesh.stock==="turf"?.012:mesh.positions[i+1]!<.04?.028:.056,5);
      expect(mesh.positions[i+2]!).toBeGreaterThanOrEqual(c[1]!);expect(mesh.positions[i+2]!).toBeLessThanOrEqual(Math.min(1180.001,c[3]!));
     }
    }
   }
   expect({road,walk,verge}).toEqual(drawShkolnayaCourtSpine(new Survey(lod)));
  }
 });
});