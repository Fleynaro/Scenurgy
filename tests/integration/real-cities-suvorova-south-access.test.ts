
import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSuvorovaSouthAccess,suvorovaSouthAccessBounds,suvorovaSouthAccessCells,suvorovaSouthAccessGeometry as geom,suvorovaSouthAccessSource as source} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9904/suvorova-south-access";
import before from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9904/suvorova-south-seam/surface.generated.json";
const build=(lod:"near"|"mid"|"far",cell?:string,overview=false)=>{
 const s=new Survey(lod),counts=drawSuvorovaSouthAccess(s,cell,overview),m=s.model();
 return {counts,m,triangles:m.meshes.reduce((n,m)=>n+m.indices.length/3,0)};
};
const y=(s:ReturnType<typeof build>,end:string)=>s.m.meshes.flatMap(m=>m.surfaces!.filter(r=>r.part.endsWith(end)).flatMap(r=>
 Array.from({length:r.indexCount},(_,i)=>m.positions[m.indices[i+r.firstIndex]!*3+1]!)));
describe("open side lane at Suvorova 16164373",()=>{
 it("continues the mapped centreline and sidewalk, then uses only the witnessed start of the offshoot",()=>{
  expect(geom.roadAxis[0]).toEqual(before.roadAxis.at(-1));expect(geom.walkAxis[0]).toEqual(before.walkAxis.at(-1));
  expect(geom.roadAxis.at(-1)![1]).toBe(source.southN);
  expect(geom.mouthAxis).toEqual(source.mouth.line);
  expect(geom.roadAxis.some(p=>JSON.stringify(p)===JSON.stringify(geom.mouthAxis[0]))).toBe(true);
  expect(geom.kerbStart).toEqual(before.curbs["x7-z-10"].at(-1)!.at(-1));
  expect([geom.oldRoadGapM,geom.oldWalkGapM]).toEqual([0,0]);
  expect(geom.curbCutM).toBeCloseTo(5.120838,5);
  expect(geom.mouthM).toBeLessThan(source.witnessedMouthLimitM);
 });
 it("lowers the sole crossing below sidewalk height, with no second asphalt layer at distance",()=>{
  expect(suvorovaSouthAccessCells).toEqual(["x7-z-10","x7-z-11","x8-z-10","x8-z-11","x8-z-12"]);
  const near=build("near"),cross=build("near","x8-z-11"),mid=build("mid"),far=build("far"),overview=build("far",undefined,true);
  expect(Object.keys(geom.access)).toEqual(["x8-z-11"]);
  expect(cross.counts.mouth).toBe(near.counts.mouth);expect(cross.counts.crossing).toBe(near.counts.crossing);
  expect(cross.counts.crossing).toBeGreaterThan(0);
  expect(y(cross,".crossing").every(n=>Math.abs(n-.039)<.00001)).toBe(true);
  expect(geom.areasM2.crossing).toBeCloseTo(10.851435,5);
  expect(near.triangles).toBeGreaterThan(mid.triangles);expect(mid.triangles).toBeGreaterThan(far.triangles);
  expect(overview.counts.mouth+overview.counts.crossing+overview.counts.walk).toBe(0);
  expect(Object.values(suvorovaSouthAccessBounds).every(v=>v.length===4&&v.every(Number.isFinite))).toBe(true);
 });
});
