import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawEastResidentialGround,eastResidentialBounds,eastResidentialSource} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/northeast-mulyanka-east-residential";
import {drawKufoninaEastThroughWalk,kufoninaEastThroughAreas as stats,kufoninaEastThroughBounds,kufoninaEastThroughJoints as joints,kufoninaEastThroughSource as source} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/kufonina-east-through-walk";

const triangles=(s:Survey)=>s.model({}).meshes.reduce((a,m)=>a+m.indices.length/3,0);
describe("Kufonina east public through route",()=>{
 it("ties the surveyed drive, walk and commerce link to exact common vertices",()=>{
  expect(joints.westernArcade).toEqual(eastResidentialSource.route["2861236"].axis[0]);
  expect(source.lanes.frontage.axis).toContainEqual(joints.westernArcade);
  for(const k of ["northCap","southCap"] as const){
   expect(source.lanes.pavement.axis).toContainEqual(joints[k]);
   expect(source.lanes.frontage.axis).toContainEqual(joints[k]);
  }
  expect(source.lanes.shopShortcut.axis).toEqual([joints.southCap,joints.existingShopPath]);
  expect(source.lanes.pavement.ref.id).toBe("14304317");
  expect(source.lanes.shopShortcut.ref.id).toBe("14304317");
  expect(source.lanes.frontage.ref.id).toBe("14839304");
  expect(stats.frontageM).toBeCloseTo(154.5323,4);
  expect(stats.directWalkM+stats.shopWalkM).toBeCloseTo(200.8771,4);
  expect(stats.overlapM2).toBe(0);
  expect(stats.greenM2).toBeCloseTo(574.4423,4);
 });
 it("extends real streaming bounds, preserves every surface already in Far, and emits no offshore tiles",()=>{
  const keys=Object.keys(kufoninaEastThroughBounds);
  expect(keys).toEqual(["x20-z17","x20-z18","x20-z19"]);
  expect(eastResidentialBounds["x20-z18"]?.[2]).toBeGreaterThan(1980);
  const a=new Survey("near");drawKufoninaEastThroughWalk(a);
  const b=new Survey("far");drawKufoninaEastThroughWalk(b);
  expect(triangles(a)).toBeGreaterThan(75);
  expect(triangles(b)).toBe(triangles(a));
  const e=new Survey("near");drawEastResidentialGround(e,"x20-z18");
  const parts=e.model({}).meshes.flatMap(m=>m.surfaces??[]).map(r=>r.part);
  expect(parts).toContain("kondratovo.kufoninaEastThrough.x20-z18.road");
  expect(parts).toContain("kondratovo.kufoninaEastThrough.x20-z18.walk");
  expect(parts).toContain("kondratovo.kufoninaEastThrough.x20-z18.green");
  expect(parts).not.toContain("kondratovo.kufoninaEastThrough.x20-z19.road");
 });
});
