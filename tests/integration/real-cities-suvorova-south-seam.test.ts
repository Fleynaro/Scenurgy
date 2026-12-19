
import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSuvorovaSouthSeam,suvorovaSouthSeamBounds,suvorovaSouthSeamCells,suvorovaSouthSeamGeometry as south,suvorovaSouthSeamSource as source} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9904/suvorova-south-seam";
import {drawSuvorovaFieldTail,suvorovaFieldTailGeometry as north} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/suvorova-field-tail";
const build=(lod:"near"|"mid"|"far",cell?:string,overview=false)=>{
 const s=new Survey(lod),counts=drawSuvorovaSouthSeam(s,cell,overview),m=s.model();
 return {counts,m,triangles:m.meshes.reduce((n,m)=>n+m.indices.length/3,0)};
};
describe("Suvorova 9903 to 9904 cartographic seams",()=>{
 it("ties together the exact road, sidewalk and kerb vertices without advancing the archive cut",()=>{
  expect([source.road.source.id,source.walk.source.id]).toEqual(["13565979","18357094"]);
  expect(south.roadAxis.slice(0,2)).toEqual([north.roadAxis.at(-1),source.road.line[0]]);
  expect(south.walkAxis.slice(0,2)).toEqual([north.walkAxis.at(-1),source.walk.line[0]]);
  expect(south.walkAxis.slice(1)).toEqual(source.walk.line.filter(p=>p[1]!>=source.southN));
  expect(south.roadAxis.at(-1)![1]).toBe(source.southN);
  expect(south.kerbStart).toEqual(north.curbs["x6-z-8"].at(-1)!.at(-1));
  expect([south.oldRoadGapM,south.oldWalkGapM]).toEqual([0,0]);
  expect(south.sourceRoadGapM).toBeCloseTo(.03968,5);expect(south.sourceWalkGapM).toBeCloseTo(.03969,5);
  expect(south.roadM).toBeCloseTo(252.721788,5);expect(south.walkM).toBeCloseTo(252.524562,5);
 });
 it("adds only its own four game cells and preserves the earlier road stock in the shared cell",()=>{
  expect(suvorovaSouthSeamCells).toEqual(["x6-z-8","x6-z-9","x7-z-10","x7-z-9"]);
  for(const id of suvorovaSouthSeamCells){
   const b=suvorovaSouthSeamBounds[id]!,alone=build("near",id);
   expect(b).toHaveLength(4);expect(b.every(Number.isFinite)).toBe(true);
   expect(alone.m.meshes.every(m=>m.surfaces!.every(s=>s.part.includes(id)))).toBe(true);
  }
  const both=new Survey("near");drawSuvorovaFieldTail(both,"x6-z-8");drawSuvorovaSouthSeam(both,"x6-z-8");
  const tags=both.model().meshes.flatMap(m=>m.surfaces!.map(s=>s.part));
  expect(tags.filter(t=>t.includes(".13565979.asphalt."))).toHaveLength(2);
  expect(tags.filter(t=>t.includes(".18357094.walk."))).toHaveLength(2);
  const near=build("near"),far=build("far"),overview=build("far",undefined,true);
  expect(near.counts.shrubs).toBeGreaterThanOrEqual(72);
  expect(near.triangles).toBeGreaterThan(far.triangles);
  expect(overview.counts).toEqual({asphalt:near.counts.asphalt,walk:0,border:0,shoulder:0,paint:0,kerbs:0,shrubs:0});
 });
});
