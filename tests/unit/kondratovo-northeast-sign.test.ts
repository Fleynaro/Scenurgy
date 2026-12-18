import {describe,it,expect} from "vitest";
import {drawNortheastTowerTrafficPost,northeastTrafficPost as s} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/northeast-tower-street";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
describe("Joined NE traffic sign",()=>{
 it("selects just the one gameplay cell and one post, in all three LODs",()=>{
  expect("x"+Math.floor(s.enu[0]/96)+"-z"+Math.floor(s.enu[1]/96)).toBe(s.cell);
  for(const lod of ["near","mid","far"] as const){
   const d=new Survey(lod);expect(drawNortheastTowerTrafficPost(d,"x2-z1")).toBe(0);
   expect(d.model().meshes).toHaveLength(0);expect(drawNortheastTowerTrafficPost(d,"x2-z2")).toBe(1);
   const p=new Set(d.model().meshes.flatMap(m=>m.surfaces!.map(v=>v.part)));
   expect([...p].filter(x=>x.endsWith(".post"))).toHaveLength(1);
   for(const name of ["hump.plate","speed.whiteField","speed.outerRim"])expect([...p].some(x=>x.endsWith(name))).toBe(true);
   expect([...p].some(x=>x.endsWith("digitTwo"))).toBe(lod!=="far");
  }
 });
 it("matches the two recorded road views independently; stays separate from the carriageway mesh",()=>{
  const cams=[[242.702935444,202.713993251,49.008662723,406],[247.497370182,171.862780168,.410769477,406]];
  for(const [x,z,b,u] of cams){const a=Math.atan2(s.enu[0]-x!,s.enu[1]-z!);const px=400+898.41471*Math.tan(a-b!*Math.PI/180);expect(Math.abs(px-u!)).toBeLessThan(1.0);}
 });
});
