import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawArtemyevskayaInnerCourt,artemyevskayaInnerCourtBounds as b,artemyevskayaInnerCourtMetrics as m,artemyevskayaInnerCourtSource as source} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/observed-artemyevskaya-inner-court";
import {drawShkolnayaObservedGround} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/shkolnaya-observed-ground";

describe("The surveyed Artemyevskaya inner court",()=>{
 it("takes the three published road points and preserves all eight measured mesh joins",()=>{
  expect([source.road.source.id,source.road.source.index]).toEqual(["19445591",314]);
  expect(source.road.points).toEqual([[1025.7679,1093.6229],[1035.33062,1080.93232],[1055.96373,1054.91684]]);
  expect(m.roadAxisM).toBeCloseTo(49.0945,4);
  expect(m.roadAreaM2).toBeGreaterThan(238);
  expect(Object.values(m.joins)).toEqual(Array(8).fill(0));
 });
 it("keeps all source intersections without repeating the northern path",()=>{
  expect(source.walks.map(w=>[w.source.id,w.source.index])).toEqual([["1639692",408],["5912672",436],["6472058",467],["14211994",424]]);
  expect(source.walks[0]!.points[1]).toEqual(source.walks[1]!.points.at(-1));
  expect(source.walks[0]!.points[2]).toEqual(source.walks[2]!.points[0]);
  expect(source.walks[1]!.points[0]).toEqual(source.walks[3]!.points.at(-1));
  expect(source.publishedNorthPath.toM).toEqual(95);
  expect(m.walks["14211994"].axisInRenderedPathM).toBeCloseTo(27.3351,4);
  expect(Object.values(m.walks).reduce((a,c)=>a+c.axisInRenderedPathM,0)).toBeCloseTo(279.9895,4);
  expect(Object.keys(m.verges)).toEqual(["1133299","1884179","1884181"]);
 });
 it("streams each original surface exactly once inside the four clipped cells",()=>{
  expect(Object.keys(b)).toEqual(["x10-z10","x10-z11","x11-z10","x11-z11"]);
  for(const lod of ["near","mid","far"] as const){
   let road=0,walk=0,verge=0;
   for(const cell of Object.keys(b)){
    const s=new Survey(lod),r=drawShkolnayaObservedGround(s,cell).artemyevskayaInner;
    road+=r.road;walk+=r.walk;verge+=r.verge;
    const c=b[cell as keyof typeof b],solo=new Survey(lod);drawArtemyevskayaInnerCourt(solo,cell);
    for(const mesh of solo.model().meshes){
     expect(["asphalt","paving","turf"]).toContain(mesh.stock);
     for(const a of mesh.surfaces??[])expect(a.part).not.toMatch(/entrance|access|parking|door/i);
     for(let i=0;i<mesh.positions.length;i+=3){
      expect(mesh.positions[i]!).toBeGreaterThanOrEqual(c[0]!);expect(mesh.positions[i]!).toBeLessThanOrEqual(c[2]!);
      expect(mesh.positions[i+1]!).toBeCloseTo(mesh.stock==="turf"?.012:mesh.stock==="asphalt"?.027:.047,5);
      expect(mesh.positions[i+2]!).toBeGreaterThanOrEqual(c[1]!);expect(mesh.positions[i+2]!).toBeLessThanOrEqual(c[3]!);
     }
    }
   }
   expect({road,walk,verge}).toEqual(drawArtemyevskayaInnerCourt(new Survey(lod)));
  }
 });
});