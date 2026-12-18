import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawShkolnayaFootways as draw,shkolnayaFootwaysBounds as bounds,shkolnayaFootwaysMetrics as m,shkolnayaFootwaysSource as s} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/shkolnaya-public-footway-infill/index";
import {yablokovaSchoolLinkSource as prev} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/yablokova-school-link/index";

describe("Shkolnaya archive pedestrian infill",()=>{
 it("copies four signed, connected outdoor paths without invented driveways, approaches, or building overlap",()=>{
  expect([s.west,s.receiver,s.east,s.long].map(x=>[x.id,x.tile,x.index])).toEqual([
   ["2197352","15/21491/9901",166],["18383616","15/21491/9901",169],["9677785","15/21492/9901",308],["1639692","15/21492/9901",408],
  ]);
  const walk=prev.walks[1]!.points;expect(walk[0]).toEqual(s.joins.schoolOriginalEast);expect(walk.at(-1)).toEqual(s.joins.schoolOriginalWest);
  expect([m.westSchoolGapM,m.eastSchoolGapM,m.westBranchGapM,m.eastBranchGapM,m.overlapRoadM2,m.overlapEarlierWalkM2,m.overlapHousingM2]).toEqual([0,0,0,0,0,0,0]);
  const len=Object.entries(m).filter(([k])=>k.endsWith("LengthM")).reduce((a,[,v])=>a+v,0);expect(len).toBeCloseTo(112.091753,5);
 });
 it("respects the east and north sector and draws each 96 m cell once",()=>{
  const keys=Object.keys(bounds);expect(keys).toHaveLength(4);expect(draw(new Survey("near"),"x11-z12")).toBe(0);
  let faces=0;
  const [sw,se,ne,nw]=s.cornersEnu,ratio=(ne![0]!-se![0]!)/(ne![1]!-se![1]!),north=(ne![1]!-nw![1]!)/(ne![0]!-nw![0]!);
  expect(sw).toHaveLength(2);
  for(const key of keys){
   const d=new Survey("near");faces+=draw(d,key);
   for(const mesh of d.model().meshes)for(let i=0;i<mesh.positions.length;i+=3){
    const x=mesh.positions[i]!,z=mesh.positions[i+2]!;
    expect(x).toBeLessThanOrEqual(se![0]!+(z-se![1]!)*ratio+.00015);
    expect(z).toBeLessThanOrEqual(nw![1]!+(x-nw![0]!)*north+.00015);
   }
  }
  expect(faces).toBe(draw(new Survey("near")));expect(faces).toBeGreaterThan(8);
 });
});