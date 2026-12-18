import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawShkolnayaWestStreetRun,shkolnayaWestStreetRunBounds as b,shkolnayaWestStreetRunMetrics as m,shkolnayaWestStreetRunSource as source} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/observed-shkolnaya-west-street-run";
import {drawShkolnayaObservedGround} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/shkolnaya-observed-ground";

describe("The surveyed west Shkolnaya drive lanes",()=>{
 it("takes both original axes without moving the roughly 9 cm source offset",()=>{
  expect(source.roads.map(r=>[r.source.id,r.source.index])).toEqual([["10800055",311],["15231057",310]]);
  expect(source.roads[0]!.points).toEqual([[920.70031,1063.76859],[949.61148,1086.30559]]);
  expect(source.roads[1]!.points).toEqual([[942.94882,1081.22678],[931.48192,1096.13842]]);
  expect(m.sourceAxisOffsetM).toBeCloseTo(.09062,5);
  expect(Object.values(m.joins)).toEqual(Array(4).fill(0));
  expect(m.roads["10800055"].axisM).toBeCloseTo(36.6575,4);
  expect(m.roads["15231057"].axisM).toBeCloseTo(18.8108,4);
  expect(Object.keys(m.verges)).toEqual(["1524115","1701912"]);
 });
 it("streams both native surfaces exactly once and owns only street and turf stock",()=>{
  expect(Object.keys(b)).toEqual(["x10-z10","x9-z10","x9-z11"]);
  for(const lod of ["near","mid","far"] as const){
   let road=0,verge=0;
   for(const cell of Object.keys(b)){
    const c=b[cell as keyof typeof b],solo=new Survey(lod),r=drawShkolnayaWestStreetRun(solo,cell),full=new Survey(lod);
    const count=(s:Survey)=>s.model().meshes.flatMap(q=>q.surfaces??[]).filter(q=>q.part.startsWith("kondratovo.shkolnaya.westStreetRun.")).length;
    drawShkolnayaObservedGround(full,cell);
    expect(count(full)).toBe(count(solo));
    road+=r.road;verge+=r.verge;
    for(const mesh of solo.model().meshes){
     expect(["asphalt","turf"]).toContain(mesh.stock);
     for(const a of mesh.surfaces??[])expect(a.part).not.toMatch(/entrance|access|parking|door/i);
     for(let i=0;i<mesh.positions.length;i+=3){
      expect(mesh.positions[i]!).toBeGreaterThanOrEqual(c[0]!);expect(mesh.positions[i]!).toBeLessThanOrEqual(c[2]!);
      expect(mesh.positions[i+1]!).toBeCloseTo(mesh.stock==="turf"?.012:.025,5);
      expect(mesh.positions[i+2]!).toBeGreaterThanOrEqual(c[1]!);expect(mesh.positions[i+2]!).toBeLessThanOrEqual(c[3]!);
     }
    }
   }
   expect({road,verge}).toEqual(drawShkolnayaWestStreetRun(new Survey(lod)));
  }
 });
});