import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawArtemyevskayaLink as draw,artemyevskayaCellBounds as bounds,artemyevskayaLinkMetrics as m,artemyevskayaLinkSource as s} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/artemyevskaya-source-link/index";
import {yablokovaSchoolLinkSource as prev} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/yablokova-school-link/index";

describe("The surveyed Artemyevskaya road, walk and crossing",()=>{
 it("ties back to mapped Shkolnaya nodes, and does not duplicate earlier roads or intersect buildings",()=>{
  expect([s.road.id,s.road.index,s.road.tile]).toEqual(["7874130",333,"15/21492/9901"]);
  expect(prev.road.points).toContainEqual(s.road.points[0]);expect(s.road.points[0]).toEqual([947.40343,1030.45525]);
  expect(prev.walks[1]!.points).toContainEqual(s.walk.points[1]);
  expect(s.crossing.points.at(-1)).toEqual(s.walk.points[0]);
  expect([s.walk.id,s.crossing.id]).toEqual(["1773914","4950460"]);
  expect([m.roadJoinGapM,m.walkJoinGapM,m.overlapOldRoadM2,m.overlapOldWalkM2,m.overlapHousingM2]).toEqual([0,0,0,0,0]);
  expect(m["7874130LengthM"]).toBeCloseTo(108.208,3);expect(m["1773914LengthM"]).toBeCloseTo(113.561,3);
  expect(m["4950460AreaM2"]).toBeGreaterThan(7);
 });
 it("keeps all vertices in the eastern half-plane limit and one native game cell",()=>{
  const keys=Object.keys(bounds);expect(keys).toHaveLength(4);expect(draw(new Survey("near"),"x11-z11")).toBe(0);
  let faces=0;
  const [a,b]=s.meridianEnu,ratio=(b![0]!-a![0]!)/(b![1]!-a![1]!);
  for(const key of keys){
   const d=new Survey("near");faces+=draw(d,key);
   for(const mesh of d.model().meshes)for(let i=0;i<mesh.positions.length;i+=3){
    const x=mesh.positions[i]!,z=mesh.positions[i+2]!;
    expect(x).toBeLessThanOrEqual(a![0]!+(z-a![1]!)*ratio+.00015);
   }
  }
  expect(faces).toBe(draw(new Survey("near")));expect(faces).toBeGreaterThan(20);
 });
});