import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawKrasavinskayaCentralCourt,krasavinskayaCentralCourtBounds as b,krasavinskayaCentralCourtMetrics as m,krasavinskayaCentralCourtSource as source} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/observed-krasavinskaya-central-court";
import {drawShkolnayaObservedGround} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/shkolnaya-observed-ground";

describe("The surveyed central Krasavinskaya court path",()=>{
 it("takes only the original missing leg and uses the existing approach down to the road",()=>{
  expect([source.main.source.id,source.main.source.index]).toEqual(["10072537",501]);
  expect([source.branch.source.id,source.branch.source.index]).toEqual(["14211994",424]);
  expect(m.actualCrossing).toEqual([978.50663532,1227.40136871]);
  expect(m.publishedRoadAxis).toEqual([970.20114969,1236.79967976]);
  expect(m.retainedEarlierApproachM).toBeCloseTo(12.5632,4);
  expect(Object.values(m.joins)).toEqual(Array(3).fill(0));
  expect(m.newAxisM).toBeCloseTo(57.1547,4);
  expect(Object.keys(m.verges)).toEqual(["1133311","1701913","1884197","2296101","3155419"]);
  expect(source.curbRuns.map(v=>v.sourceId)).toEqual(["1701913","1884197"]);
 });
 it("streams each source once, and omits the two low details at Far",()=>{
  expect(Object.keys(b)).toEqual(["x10-z12","x9-z12"]);
  for(const lod of ["near","mid","far"] as const){
   let walk=0,verge=0,curb=0;
   for(const cell of Object.keys(b)){
    const c=b[cell as keyof typeof b],solo=new Survey(lod),r=drawKrasavinskayaCentralCourt(solo,cell),full=new Survey(lod);
    const count=(s:Survey)=>s.model().meshes.flatMap(q=>q.surfaces??[]).filter(q=>q.part.startsWith("kondratovo.shkolnaya.krasavinskayaCentralCourt.")).length;
    drawShkolnayaObservedGround(full,cell);
    expect(count(full)).toBe(count(solo));
    walk+=r.walk;verge+=r.verge;curb+=r.curb;
    for(const mesh of solo.model().meshes){
     for(const a of mesh.surfaces??[])expect(a.part).not.toMatch(/entrance|access|parking|door/i);
     for(let i=0;i<mesh.positions.length;i+=3){
      expect(mesh.positions[i]!).toBeGreaterThanOrEqual(c[0]!);expect(mesh.positions[i]!).toBeLessThanOrEqual(c[2]!);
      expect(mesh.positions[i+1]!).toBeLessThanOrEqual(.088);
      expect(mesh.positions[i+2]!).toBeGreaterThanOrEqual(c[1]!);expect(mesh.positions[i+2]!).toBeLessThanOrEqual(c[3]!);
     }
    }
   }
   expect(curb).toBe(lod==="far"?0:2);
   expect({walk,verge,curb}).toEqual(drawKrasavinskayaCentralCourt(new Survey(lod)));
  }
 });
});