import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawShkolnayaKrasavinskayaWalk,shkolnayaKrasavinskayaWalkBounds as b,shkolnayaKrasavinskayaWalkMetrics as m,shkolnayaKrasavinskayaWalkSource as source} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/observed-shkolnaya-krasavinskaya-walk";
import {shkolnayaNorthForecourtSource} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/observed-shkolnaya-north-forecourt";
import {drawShkolnayaObservedGround} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/shkolnaya-observed-ground";

describe("The surveyed Shkolnaya and south Krasavinskaya walkway",()=>{
 it("continues only the missing leg between two previously existing path anchors",()=>{
  expect([source.walk.source.id,source.walk.source.index]).toEqual(["5921487",403]);
  expect(source.onlyMissingLeg.source.id).toBe("10072537");
  expect(source.onlyMissingLeg.points[0]).toEqual(shkolnayaNorthForecourtSource.tileLinkEast.points[0]);
  expect(source.onlyMissingLeg.points[1]).not.toEqual(shkolnayaNorthForecourtSource.tileLinkEast.points[1]);
  expect(source.walk.points[1]).toEqual(source.existingWestAnchor.points[0]);
  expect(m.actualCrossing).toEqual([933.80321287,1191.78940608]);
  expect(Object.values(m.joins)).toEqual(Array(3).fill(0));
  expect(m.newAxisM).toBeCloseTo(56.1563,4);
  expect(Object.keys(m.verges)).toEqual(["1524121","2296104","2296110","3155425"]);
 });
 it("streams only real path and lawn surfaces in existing cells, without tagging parking or building access",()=>{
  expect(Object.keys(b)).toEqual(["x10-z12","x9-z12"]);
  for(const lod of ["near","mid","far"] as const){
   let walk=0,verge=0;
   for(const cell of Object.keys(b)){
    const c=b[cell as keyof typeof b],solo=new Survey(lod),r=drawShkolnayaKrasavinskayaWalk(solo,cell),full=new Survey(lod);
    const count=(s:Survey)=>s.model().meshes.flatMap(q=>q.surfaces??[]).filter(q=>q.part.startsWith("kondratovo.shkolnaya.krasavinskayaWalk.")).length;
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
   expect({walk,verge}).toEqual(drawShkolnayaKrasavinskayaWalk(new Survey(lod)));
  }
 });
});