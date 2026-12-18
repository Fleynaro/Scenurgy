import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawShkolnayaNorthwestLane,shkolnayaNorthwestLaneBounds as b,shkolnayaNorthwestLaneMetrics as m,shkolnayaNorthwestLaneSource as source} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/observed-shkolnaya-northwest-lane";
import {drawShkolnayaObservedGround} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/shkolnaya-observed-ground";

describe("The observed northwestern Shkolnaya drive",()=>{
 it("takes the one original straight section and two signed pedestrian approaches",()=>{
  expect([source.lane.source.id,source.lane.source.index]).toEqual(["2295011",318]);
  expect(source.lane.points).toEqual([[953.39887,1172.34064],[982.9187,1135.22125]]);
  expect(source.lane.points[1]).toEqual(source.untouchedContinuation[0]);
  expect(source.sourceWalks.map(w=>[w.source.id,w.source.index])).toEqual([["5921488",393],["10464439",397]]);
  expect(source.sourceWalks[0]!.points.at(-1)).toEqual(m.westJoin);
  expect(m.roadLengthM).toBeCloseTo(47.4265,4);expect(m.roadM2).toBeGreaterThan(240);
  expect(m.otherEndpointLateralM).toBeLessThan(.025);
  expect(m.overlapExistingM2).toBe(0);
  expect(Object.values(m.walks).map(w=>w.roadJointGapM)).toEqual([0,0]);
 });
 it("splits each limited strip once across real cells and keeps the remaining road unmodeled",()=>{
  expect(Object.keys(b).sort()).toEqual(["x10-z11","x10-z12","x9-z12"]);
  for(const lod of ["near","mid","far"] as const){
   let road=0,walk=0;
   for(const cell of Object.keys(b)){
    const s=new Survey(lod),report=drawShkolnayaObservedGround(s,cell),r=report.northwestLane;
    road+=r.road;walk+=r.walk;
    const c=b[cell as keyof typeof b],solo=new Survey(lod);drawShkolnayaNorthwestLane(solo,cell);
    for(const mesh of solo.model().meshes){
     expect(["asphalt","paving"]).toContain(mesh.stock);
     for(const a of mesh.surfaces??[])expect(a.part).not.toMatch(/entrance|access|parking|door/i);
     for(let i=0;i<mesh.positions.length;i+=3){
      expect(mesh.positions[i]!).toBeGreaterThanOrEqual(c[0]!);expect(mesh.positions[i]!).toBeLessThanOrEqual(c[2]!);
      expect(mesh.positions[i+1]!).toBeCloseTo(mesh.stock==="paving"?.061:.028,5);
      expect(mesh.positions[i+2]!).toBeGreaterThanOrEqual(c[1]!);expect(mesh.positions[i+2]!).toBeLessThanOrEqual(Math.min(1180.001,c[3]!));
     }
    }
   }
   expect({road,walk}).toEqual(drawShkolnayaNorthwestLane(new Survey(lod)));
  }
 });
});