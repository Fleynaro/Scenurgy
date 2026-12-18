import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawObservedShkolnayaCrossing,shkolnayaCrossingMetrics,shkolnayaCrossingSource as source} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/observed-shkolnaya-crossing";
import {drawYablokovaSchoolLink,yablokovaSchoolLinkSource} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/yablokova-school-link";

describe("Surveyed pedestrian zebra on the lower Shkolnaya segment",()=>{
 it("takes exact pedestrian joints and does not create access to the nearby optional lane",()=>{
  expect([source.crossing.id,source.crossing.row]).toEqual(["699830",379]);
  expect(source.road).toBe(yablokovaSchoolLinkSource.road.id);
  expect(source.walks.map(w=>[w.id,w.row])).toEqual([["14310698",378],["10008861",440]]);
  expect(source.walks[0]!.points.at(-1)).toEqual(source.crossing.points[0]);
  expect(source.walks[1]!.points[0]).toEqual(source.crossing.points[1]);
  expect(source.walks[1]!.points.at(-1)).toEqual(yablokovaSchoolLinkSource.walks[0]!.points[0]);
  expect(shkolnayaCrossingMetrics.paintAreaM2).toBeGreaterThan(5);
  expect(shkolnayaCrossingMetrics.walkM2).toBeGreaterThan(7);
  expect(shkolnayaCrossingMetrics.pavingJointGapM2).toBe(0);
 });
 it("places six painted bars and two approaches exactly once in street Models",()=>{
  for(const lod of ["near","mid","far"] as const){
   const s=new Survey(lod);drawYablokovaSchoolLink(s,"x10-z9");
   const tags=new Set(s.model().meshes.flatMap(m=>(m.surfaces??[]).map(r=>r.part).filter(p=>p.startsWith("kondratovo.shkolnaya.crossing.699830."))));
   expect([...tags].filter(t=>t.includes(".stripe-"))).toHaveLength(6);
   expect(tags).toContain("kondratovo.shkolnaya.crossing.699830.10008861");
   expect(tags).toContain("kondratovo.shkolnaya.crossing.699830.signed-edge-pad");
   expect(tags).toContain("kondratovo.shkolnaya.crossing.699830.signed-edge-joint");
   expect(tags).not.toContain("kondratovo.shkolnaya.crossing.699830.14310698");
   expect(shkolnayaCrossingMetrics.alreadyOnDeck).toEqual(["14310698"]);
  }
  expect(drawObservedShkolnayaCrossing(new Survey("near"),"x10-z8")).toBe(0);
 });
});
