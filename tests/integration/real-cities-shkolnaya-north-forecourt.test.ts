import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawShkolnayaNorthForecourt,shkolnayaNorthForecourtBounds as b,shkolnayaNorthForecourtMetrics as m,shkolnayaNorthForecourtSource as source} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/observed-shkolnaya-north-forecourt";
import {drawShkolnayaObservedGround} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/shkolnaya-observed-ground";

describe("The surveyed north Shkolnaya forecourt path",()=>{
 it("continues the mapped promenade and seals two source sheets without snapping either axis",()=>{
  expect([source.longForecourt.source.id,source.longForecourt.source.index]).toEqual(["10464437",406]);
  expect(source.tileLinkEast.source.id).toBe("10072537");
  expect(source.tileLinkWest.source.id).toBe("10072537");
  expect(source.tileLinkEast.source.tile).not.toEqual(source.tileLinkWest.source.tile);
  expect(source.tileLinkEast.points[0]).toEqual(source.longForecourt.points[0]);
  expect(source.tileLinkWest.points[1]).toEqual(source.westReceiver.points[1]);
  expect(m.sourceTileGapM).toBeCloseTo(.039660,6);
  expect(Object.values(m.joins)).toEqual(Array(6).fill(0));
  expect(m.newAxisM).toBeCloseTo(131.5093,4);
  expect(Object.keys(m.verges)).toEqual(["3155424","3497153","4320379","4590025"]);
 });
 it("streams each original surface exactly once in the old active owner cells",()=>{
  expect(Object.keys(b)).toEqual(["x10-z11","x9-z11","x9-z12"]);
  for(const lod of ["near","mid","far"] as const){
   let walk=0,verge=0;
   for(const cell of Object.keys(b)){
    const c=b[cell as keyof typeof b],solo=new Survey(lod),r=drawShkolnayaNorthForecourt(solo,cell),full=new Survey(lod);
    const count=(s:Survey)=>s.model().meshes.flatMap(q=>q.surfaces??[]).filter(q=>q.part.startsWith("kondratovo.shkolnaya.northForecourt.")).length;
    drawShkolnayaObservedGround(full,cell);
    expect(count(full)).toBe(count(solo));
    walk+=r.walk;verge+=r.verge;
    for(const mesh of solo.model().meshes){
     expect(["asphalt","turf"]).toContain(mesh.stock);
     for(const a of mesh.surfaces??[])expect(a.part).not.toMatch(/entrance|access|parking|door/i);
     for(let i=0;i<mesh.positions.length;i+=3){
      expect(mesh.positions[i]!).toBeGreaterThanOrEqual(c[0]!);expect(mesh.positions[i]!).toBeLessThanOrEqual(c[2]!);
      expect(mesh.positions[i+1]!).toBeCloseTo(mesh.stock==="turf"?.012:.054,5);
      expect(mesh.positions[i+2]!).toBeGreaterThanOrEqual(c[1]!);expect(mesh.positions[i+2]!).toBeLessThanOrEqual(c[3]!);
     }
    }
   }
   expect({walk,verge}).toEqual(drawShkolnayaNorthForecourt(new Survey(lod)));
  }
 });
});