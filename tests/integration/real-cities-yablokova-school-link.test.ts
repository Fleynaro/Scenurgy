import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawYablokovaSchoolLink as draw,yablokovaSchoolLinkCellBounds as bounds,yablokovaSchoolLinkMetrics as metric,yablokovaSchoolLinkSource as source} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/yablokova-school-link/index";
import {yablokovaPublicAdvanceSource as preceding} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/yablokova-public-advance/public-advance";

describe("Existing Shkolnaya street and walk graph",()=>{
 it("continues at the exact mapped junction and does not add a Yablokova road or fake sidewalk join",()=>{
  expect([source.road.id,source.road.index,source.road.tile]).toEqual(["352128",319,"15/21492/9901"]);
  expect(source.road.points.at(-1)).toEqual(preceding.road.points.at(-1));
  expect(source.join.node).toEqual([1041.72134,911.39860]);expect(metric.junctionGapM).toBe(0);
  expect(source.walks.map(w=>[w.id,w.index])).toEqual([["2253563",386],["2197352",404]]);
  expect(source.walks[1]!.points).toContainEqual(source.walks[0]!.points.at(-1));
  expect(source.review.westernSourceFragment.gapM).toBeCloseTo(.03966,4);
  expect(metric.overlapOldRoadM2).toBe(0);expect(metric.overlapOldWalkM2).toBe(0);
  expect(metric["352128LengthM"]).toBeCloseTo(238.49506,4);
  for(const [k,v] of Object.entries(metric))if(k.endsWith("HouseOverlapM2"))expect(v).toBe(0);
 });
 it("partitions plan faces with stable bounds in four 96m game cells",()=>{
  expect(Object.keys(bounds).sort()).toEqual(["x10-z10","x10-z9","x9-z10","x9-z11"]);
  const s=new Survey("near"),whole=draw(s);let count=0;
  for(const [id,b] of Object.entries(bounds)){
   const d=new Survey("near");count+=draw(d,id);
   for(const m of d.model().meshes)for(let i=0;i<m.positions.length;i+=3){
    expect(m.positions[i]).toBeGreaterThanOrEqual(b[0]!);expect(m.positions[i]).toBeLessThanOrEqual(b[2]!);
    expect(m.positions[i+2]).toBeGreaterThanOrEqual(b[1]!);expect(m.positions[i+2]).toBeLessThanOrEqual(b[3]!);
   }
  }
  expect(count).toBe(whole);expect(whole).toBeGreaterThan(10);expect(draw(new Survey("near"),"x8-z10")).toBe(0);
 });
});