
import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSuvorovaFieldTail,suvorovaFieldTailBounds,suvorovaFieldTailCells,suvorovaFieldTailEvidence as evidence,suvorovaFieldTailGeometry as geom} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/suvorova-field-tail";
import earlier from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/suvorova-south-public-sidewalk/source.json";
import before from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/suvorova-field-junction/layout.json";
const line=(points:readonly number[][])=>points.slice(1).reduce((n,p,i)=>n+Math.hypot(p[0]!-points[i]![0]!,p[1]!-points[i]![1]!),0);
const src=(id:keyof typeof earlier.archive)=>earlier.archive[id][0]!.lines[0]!;
const build=(lod:"near"|"mid"|"far",cell?:string,overview=false)=>{
 const s=new Survey(lod),counts=drawSuvorovaFieldTail(s,cell,overview),m=s.model();
 return {counts,m,triangles:m.meshes.reduce((n,m)=>n+m.indices.length/3,0)};
};
describe("Suvorova at the 9903 public archive edge",()=>{
 it("continues the source roadway and separate eastern walk from the exact published seams",()=>{
  expect(geom.roadAxis).toEqual([before.main.at(-1),src("13565979").at(-1)]);
  expect(geom.walkAxis).toEqual([earlier.to,...src("18357094").slice(-3)]);
  expect(geom.roadM).toBeCloseTo(line(geom.roadAxis),5);
  expect(geom.walkM).toBeCloseTo(line(geom.walkAxis),5);
  expect([geom.oldRoadGapM,geom.oldWalkGapM,geom.oldKerbGapM]).toEqual([0,0,0]);
  expect(evidence.stations).toHaveLength(6);
  expect(before.branch).toHaveLength(5); // Existing gravel fork is kept from the earlier builder.
 });
 it("owns all five game cells without duplicating asphalt or forcing an overview detail load",()=>{
  expect(suvorovaFieldTailCells).toEqual(["x5-z-6","x5-z-7","x6-z-6","x6-z-7","x6-z-8"]);
  const entire=build("near");
  expect(entire.m.meshes.find(m=>m.surfaces!.some(s=>s.part.includes(".18357094.walk.")))?.stock).toBe("asphalt");
  for(const id of suvorovaFieldTailCells){
   const b=suvorovaFieldTailBounds[id]!,alone=build("near",id);
   expect(b).toHaveLength(4);expect(b.every(Number.isFinite)).toBe(true);
   expect(alone.m.meshes.every(m=>m.surfaces!.every(s=>s.part.includes(id)))).toBe(true);
   expect(alone.m.meshes.every(m=>m.positions.every(Number.isFinite))).toBe(true);
  }
  const wholeCells=suvorovaFieldTailCells.map(c=>build("near",c).triangles);
  expect(wholeCells.reduce((a,b)=>a+b,0)).toBe(entire.triangles);
  const mid=build("mid"),far=build("far"),overview=build("far",undefined,true);
  expect(entire.counts.shrubs).toBeGreaterThanOrEqual(35);
  expect(entire.triangles).toBeGreaterThan(mid.triangles);
  expect(mid.triangles).toBeGreaterThan(far.triangles);
  expect(overview.counts).toEqual({asphalt:entire.counts.asphalt,walk:0,border:0,shoulder:0,paint:0,kerbs:0,shrubs:0});
  expect(build("near","x8-z-6").triangles).toBe(0);
 });
});
