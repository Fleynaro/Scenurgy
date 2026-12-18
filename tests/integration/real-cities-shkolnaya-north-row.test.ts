import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawShkolnayaNorthRow,shkolnayaNorthRowBounds as b,shkolnayaNorthRowMetrics as m,shkolnayaNorthRowSource as source} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/observed-shkolnaya-north-row";
import {drawShkolnayaObservedGround,shkolnayaObservedGroundMetrics} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/shkolnaya-observed-ground";

describe("The surveyed northern Shkolnaya row",()=>{
 it("takes only two genuine footway lines and the neighboring source lawn",()=>{
  expect(source.sourceWalks.map(w=>[w.source.id,w.source.index])).toEqual([["18820695",421],["18820696",416]]);
  expect(source.verge.source.id).toBe("1133312");
  expect(m.sourceJoin).toEqual([993.327658,1154.747004]);
  expect(m.branchOverrunM).toBeCloseTo(1.2793,4);
  expect(m.paths["18820695"].lengthM).toBeCloseTo(60.5555,4);
  expect(m.paths["18820696"].lengthM).toBeCloseTo(14.4721,4);
  expect(m.jointGapM2).toBe(0);
  expect(m.walkM2).toBeGreaterThan(115);
  expect(m.grassedM2).toBeGreaterThan(150);
  expect(shkolnayaObservedGroundMetrics.pavementOverlapM2).toBe(0);
 });
 it("streams each split once, stops at the north sector limit and does not invent an access",()=>{
  expect(Object.keys(b).sort()).toEqual(["x10-z11","x10-z12"]);
  for(const lod of ["near","mid","far"] as const){
   let paving=0,grass=0;
   for(const cell of Object.keys(b)){
    const s=new Survey(lod),report=drawShkolnayaObservedGround(s,cell),r=report.northRow;
    paving+=r.paving;grass+=r.grass;
    const c=b[cell as keyof typeof b],solo=new Survey(lod);drawShkolnayaNorthRow(solo,cell);
    for(const mesh of solo.model().meshes){
     expect(["asphalt","turf"]).toContain(mesh.stock);
     for(const a of mesh.surfaces??[])expect(a.part).not.toMatch(/entrance|access|car|ramp|door/i);
     for(let i=0;i<mesh.positions.length;i+=3){
      expect(mesh.positions[i]!).toBeGreaterThanOrEqual(c[0]!);expect(mesh.positions[i]!).toBeLessThanOrEqual(c[2]!);
      expect(mesh.positions[i+1]!).toBeCloseTo(mesh.stock==="turf"?.012:.056,5);
      expect(mesh.positions[i+2]!).toBeGreaterThanOrEqual(c[1]!);expect(mesh.positions[i+2]!).toBeLessThanOrEqual(Math.min(1180.001,c[3]!));
     }
    }
   }
   expect({paving,grass}).toEqual(drawShkolnayaNorthRow(new Survey(lod)));
  }
 });
});