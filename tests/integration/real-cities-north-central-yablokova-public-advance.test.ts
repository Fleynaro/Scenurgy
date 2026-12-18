import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {yablokovaApproachSource} from "../../asset-packs/real-cities/perm/kondratovo/chunks/yablokova-approach";
import {yablokovaFirstPublicBlockSource} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/northeast-expansion/first-public-block";
import {drawKondratovoYablokovaPublicAdvance as draw,yablokovaPublicAdvanceSource as p,yablokovaPublicAdvanceMetrics as m,
 yablokovaPublicAdvanceCells as cells,yablokovaPublicAdvanceCellBounds as bounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/yablokova-public-advance/public-advance";
const take=(cell?:string)=>{const s=new Survey("mid"),f=draw(s,cell),v=s.model();return {f,v,n:v.meshes.reduce((t,s)=>t+s.indices.length/3,0)};};
describe("Yablokova public advance",()=>{
 it("continues only two signed public feature IDs without snapping either cut",()=>{
  expect([p.tile,p.road.id,p.road.index,p.walk.id,p.walk.index]).toEqual(["15/21492/9901","7678982",345,"10548035",503]);
  expect(yablokovaApproachSource[1].points.at(-1)).toEqual([893.43506,774.62643]);
  expect(p.road.points[0]).toEqual([893.47472,774.62644]);expect(p.road.points.at(-1)).toEqual([1041.72134,911.3986]);
  expect(yablokovaFirstPublicBlockSource.features.find(s=>s.id===p.walk.id)!.points.at(-1)).toEqual([893.43217,787.51879]);
  expect(p.walk.points[0]).toEqual([893.47184,787.5188]);expect(p.walk.points.at(-1)).toEqual([957.28295,853.93851]);
  expect(m.roadOpenPageGapM).toBeCloseTo(.03966,5);expect(m.walkOpenPageGapM).toBeCloseTo(.03967,5);
 });
 it("repairs only the two narrow page gaps, not protected or unverified side roads",()=>{
  const {v,f}=take();
  expect(m.roadLengthM).toBeGreaterThan(198);expect(m.roadLengthM).toBeLessThan(209);
  expect(m.walkLengthM).toBeGreaterThan(91);expect(m.walkLengthM).toBeLessThan(104);
  expect(m.roadSeamAreaM2).toBeGreaterThan(.13);expect(m.roadSeamAreaM2).toBeLessThan(.35);
  expect(m.walkSeamAreaM2).toBeGreaterThan(.04);expect(m.walkSeamAreaM2).toBeLessThan(.1);
  expect(m.overlapOldRoadM2).toBe(0);expect(m.overlapOldWalkM2).toBe(0);
  expect(f.curbFaces).toBeGreaterThan(3);
  const names=v.meshes.flatMap(x=>x.surfaces??[]).map(x=>x.part);
  expect(names.every(s=>s.includes("7678982")||s.includes("10548035"))).toBe(true);
  expect(names.some(s=>/18980831|14815213|privateAccess|building/i.test(s))).toBe(false);
 });
 it("owns only its explicit near-cell bounds and reproduces the full-scene triangle count",()=>{
  expect(cells.slice(0,2)).toEqual(["x10-z8","x10-z9"]);
  expect(cells).toContain("x9-z8");
  expect(take("x8-z7").n).toBe(0);
  expect(cells.reduce((n,id)=>n+take(id).n,0)).toEqual(take().n);
  for(const [id,b] of Object.entries(bounds)){
   const c=id.split("-z").map(v=>+v.replace("x","")),e=c[0]!*96,n=c[1]!*96;
   expect(b[0]).toBeGreaterThanOrEqual(e);expect(b[2]).toBeLessThanOrEqual(e+96);
   expect(b[1]).toBeGreaterThanOrEqual(n);expect(b[3]).toBeLessThanOrEqual(n+96);
  }
 });
});
