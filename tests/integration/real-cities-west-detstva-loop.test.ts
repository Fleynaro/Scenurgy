import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthwestHousing,northwestHousing,northwestHousingCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
import {drawNorthwestPublicBranches} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-public-branches";
import {drawWestDetstvaLoop,westDetstvaLoopBounds,westDetstvaLoopEvidence as g} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/west-detstva-loop";
const area=([a,b,c]:number[][])=>Math.abs((b![0]!-a![0]!)*(c![1]!-a![1]!)-(b![1]!-a![1]!)*(c![0]!-a![0]!))/2;
describe("west Detstva source loop extension",()=>{
 it("continues two originals and retains both flanking native nodes and the small fractional gap",()=>{
  expect(g.paths.map(p=>[p.id,p.row])).toEqual([["20324949",71],["3642938",67],["11853544",83]]);
  expect(g.paths[0]?.axis[0]).toEqual(g.connections.south);
  expect(g.paths[0]?.axis.at(-1)).toEqual(g.paths[1]?.axis[0]);
  const north=g.paths[2]!.axis.at(-1)!;
  expect(Math.hypot(north[0]!-g.connections.north[0]!,north[1]!-g.connections.north[1]!)).toBeLessThan(.005);
  expect(g.connections.sourceGapNorthM).toBeCloseTo(.1085,4);
  expect(g.paths.reduce((a,p)=>a+p.lengthM,0)).toBeCloseTo(191.112,3);
  const patches=Object.values(g.cells).flatMap(c=>[...c.road,...c.gravel]);
  expect(patches.reduce((a,t)=>a+area(t),0)).toBeCloseTo(g.roadAreaM2,1);
  expect(g.reusedAreaM2).toBeGreaterThan(5);
  expect(g.gravelAreaM2).toBeCloseTo(135.095,3);
  expect(Object.keys(westDetstvaLoopBounds)).toEqual(["x2-z14","x2-z15","x3-z14","x3-z15"]);
  let n=0;
  for(const id of Object.keys(westDetstvaLoopBounds)){
   const s=new Survey("near");n+=drawWestDetstvaLoop(s,id);
   expect(s.model().meshes.every(m=>m.positions.every(Number.isFinite))).toBe(true);
  }
  expect(n).toBe(patches.length);
  const s=new Survey("near");drawNorthwestPublicBranches(s,"x2-z15");
  expect(s.model().meshes.flatMap(m=>m.surfaces??[]).some(r=>r.part.includes("detstva.west-loop"))).toBe(true);
 });
 it("keeps all 12 new place-specific source owners with no added exterior features",()=>{
  const owners=Object.entries(g.groups);
  expect(owners).toHaveLength(12);
  expect(owners.reduce((a,[,h])=>a+h.source.length,0)).toBe(13);
  for(const [id,b] of owners){
   expect(northwestHousing[id]?.bounds).toEqual(b.bounds);
   expect(northwestHousingCards.find(c=>c.id.endsWith(id))).toBeDefined();
   const s=new Survey("near");drawNorthwestHousing(s,b.owner);
   const p=s.model().meshes.flatMap(m=>m.surfaces??[]).filter(r=>r.part.includes(".b"+id+"."));
   expect(p.some(r=>r.part.endsWith(".roof"))).toBe(true);
   expect(p.some(r=>/window|door|entrance/i.test(r.part))).toBe(false);
  }
 });
});
