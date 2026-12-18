import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawShkolnayaWestSeam as draw,shkolnayaWestSeamBounds as bounds,shkolnayaWestSeamMetrics as m,shkolnayaWestSeamSource as s} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/yablokova-school-west-seam/index";

describe("Independently owned Shkolnaya join at the archive split",()=>{
 it("copies only its assigned range, including the 4cm same-ID cut but no overlaps",()=>{
  expect([s.road.id,s.road.index,s.road.tile]).toEqual(["352128",108,"15/21491/9901"]);
  expect(s.span.eastId).toBe("15/21492/9901#319");expect(s.road.ourPoints[0]).toEqual(s.road.original[1]);
  expect(s.road.ourPoints[1]).toEqual([857.39628,1143.49222]);expect(m.streetM).toBeCloseTo(57.8728,3);
  expect(m.eastArchiveGapM).toBeCloseTo(.03966,5);
  expect([m.eastHoleM,m.eastOverlapM2,m.houseOverlapM2]).toEqual([0,0,0]);
 });
 it("matches the two flat millimetre cap points at the other owner's road surface",()=>{
  const combined=new Survey("near");const n=draw(combined),v=combined.model().meshes.flatMap(m=>Array.from(m.positions));
  for(const [x,z] of [[860021,1145574],[854771,1141410]])
   expect(v.some((a,i)=>i%3===0&&Math.abs(a-x!/1000)<.00014&&Math.abs(v[i+1]!-.027)<.000001&&Math.abs(v[i+2]!-z!/1000)<.00014)).toBe(true);
  expect(Object.keys(bounds).sort()).toEqual(["x8-z11","x9-z11"]);
  expect(Object.keys(bounds).reduce((a,c)=>a+draw(new Survey("near"),c),0)).toEqual(n);
  expect(draw(new Survey("near"),"x8-z12")).toBe(0);
 });
});