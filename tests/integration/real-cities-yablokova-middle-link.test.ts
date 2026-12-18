import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawYablokovaMiddleLink as draw,yablokovaMiddleLinkBounds as bounds,yablokovaMiddleLinkMetrics as m,yablokovaMiddleLinkSource as s} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/yablokova-middle-link/index";
import {yablokovaPublicAdvanceSource as preceding} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/yablokova-public-advance/public-advance";

describe("The unbroken original Yablokova segment",()=>{
 it("takes exactly original vertices 7 through 12, reaches both owners, and never duplicates their road mesh",()=>{
  expect([s.source.id,s.source.tile,s.source.index]).toEqual(["7678982","15/21492/9901",345]);
  expect(s.ownedSourceRange).toEqual([7,12]);expect(s.originalRun).toHaveLength(6);
  expect(s.originalRun[0]).toEqual(preceding.road.points.at(-1));expect(s.originalRun.at(-1)).toEqual([1282.60019,1103.5738]);
  expect(m.lengthM).toBeCloseTo(308.160982,5);
  expect([m.northCapGapM,m.southGapM,m.overlapHousingM2,m.overlapNortheastM2,m.overlapPriorM2]).toEqual([0,0,0,0,0]);
 });
 it("matches the northeast renderer's cap exactly within float32 and draws each partition once",()=>{
  const keys=Object.keys(bounds);expect(keys).toHaveLength(6);
  const all=new Survey("near");const n=draw(all),v=all.model().meshes.flatMap(m=>Array.from(m.positions));
  for(const [x,z] of [[1285.14694,1105.59285],[1280.05344,1101.55475]])
   expect(v.some((a,i)=>i%3===0&&Math.abs(a-x!)<.00014&&Math.abs(v[i+1]!-.035)<.000001&&Math.abs(v[i+2]!-z!)<.00014)).toBe(true);
  expect(keys.reduce((a,k)=>a+draw(new Survey("near"),k),0)).toEqual(n);
  expect(draw(new Survey("near"),"x13-z12")).toBe(0);
 });
});