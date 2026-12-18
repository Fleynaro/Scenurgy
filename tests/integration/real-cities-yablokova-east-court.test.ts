import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawYablokovaEastCourt,yablokovaEastCourtBounds as b,yablokovaEastCourtMetrics as m,yablokovaEastCourtSource as source} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/observed-yablokova-east-court";
import {drawShkolnayaObservedGround} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/shkolnaya-observed-ground";

describe("The surveyed Yablokova east court connection",()=>{
 it("takes the full recorded drive from the existing court to Yablokova",()=>{
  expect([source.road.source.id,source.road.source.index]).toEqual(["10876474",312]);
  expect(source.road.points).toEqual([[1035.67296,984.42426],[1073.76595,936.51654]]);
  expect(m.connectsMainRoad).toBe(true);
  expect(m.touchesOriginalCourtPath).toBe(true);
  expect(m.roadAxisM).toBeCloseTo(61.2064,4);
  expect(m.pavedAxisM).toBeCloseTo(m.roadAxisM,3);
  expect(m.minPavedWidthM).toBeGreaterThan(4.5);
 });
 it("keeps all four source walks and surfaces only turf not already modeled",()=>{
  expect(source.walks.map(w=>[w.source.id,w.source.index])).toEqual([["10008861",440],["1705034",389],["6013002",466],["14465064",470]]);
  expect(m.walks["10008861"].clippedAxisM).toBeCloseTo(98.9035,4);
  expect(Object.keys(m.verges)).toEqual(["1701892","2296078","2549924"]);
  expect(Object.values(m.verges).reduce((a,c)=>a+c,0)).toBeGreaterThan(400);
 });
 it("streams each original surface exactly once inside the four clipped cells",()=>{
  expect(Object.keys(b)).toEqual(["x10-z10","x10-z9","x11-z10","x11-z9"]);
  for(const lod of ["near","mid","far"] as const){
   let road=0,walk=0,verge=0;
   for(const cell of Object.keys(b)){
    const s=new Survey(lod),r=drawShkolnayaObservedGround(s,cell).yablokovaEast;
    road+=r.road;walk+=r.walk;verge+=r.verge;
    const c=b[cell as keyof typeof b],solo=new Survey(lod);drawYablokovaEastCourt(solo,cell);
    for(const mesh of solo.model().meshes){
     expect(["asphalt","paving","turf"]).toContain(mesh.stock);
     for(const a of mesh.surfaces??[])expect(a.part).not.toMatch(/entrance|access|parking|door/i);
     for(let i=0;i<mesh.positions.length;i+=3){
      expect(mesh.positions[i]!).toBeGreaterThanOrEqual(c[0]!);expect(mesh.positions[i]!).toBeLessThanOrEqual(c[2]!);
      expect(mesh.positions[i+1]!).toBeCloseTo(mesh.stock==="turf"?.012:mesh.stock==="asphalt"?.031:.047,5);
      expect(mesh.positions[i+2]!).toBeGreaterThanOrEqual(c[1]!);expect(mesh.positions[i+2]!).toBeLessThanOrEqual(c[3]!);
     }
    }
   }
   expect({road,walk,verge}).toEqual(drawYablokovaEastCourt(new Survey(lod)));
  }
 });
});