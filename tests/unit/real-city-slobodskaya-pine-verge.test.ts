import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSlobodskayaPineVerge as draw,pineVerge as data} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/slobodskaya-terraced-brick-row/pine-verge";
import {drawSlobodskayaBrickRow} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/slobodskaya-terraced-brick-row";
const key="kondratovo.slobPines.";
const parts=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces??[]).filter(n=>n.part.startsWith(key));
const count=(s:Survey)=>parts(s).reduce((a,r)=>a+r.indexCount/3,0);
describe("Recorded roadside pines below the Slobodskaya junction",()=>{
 it("binds two public observations to three plausible, separated grounded stems",()=>{
  expect(data.roadId).toBe("16017385");expect(new Set(data.observations.map(o=>o.station)).size).toBe(2);
  expect(data.stems).toHaveLength(3);expect(data.previousSurfaceOverlapM2).toBe(0);
  expect(data.stems.every(t=>t.roadClearanceM>.50&&t.fenceClearanceM>.23&&t.groundUncertaintyM===.9)).toBe(true);
  for(let i=1;i<data.stems.length;i++){
   const a=data.stems[i-1]!,b=data.stems[i]!;
   expect(Math.hypot(a.at[0]!-b.at[0]!,a.at[1]!-b.at[1]!)).toBeGreaterThan(a.radius+b.radius);
   expect(b.height).toBeGreaterThan(a.height);
  }
  expect(data.bounds[0]).toBeGreaterThan(480);expect(data.bounds[3]).toBeLessThan(192);
 });
 it("keeps all three silhouettes at all detail levels and no Archive alterations",()=>{
  const near=new Survey("near"),mid=new Survey("mid"),far=new Survey("far"),raw=new Survey("near"),none=new Survey("near");
  drawSlobodskayaBrickRow(near,"x5-z1",false,true,false);draw(mid,"x5-z1");draw(far,"x5-z1");
  drawSlobodskayaBrickRow(raw,"x5-z1",false,false);
  draw(none,"x4-z1");
  expect(count(near)).toBeGreaterThan(count(mid));expect(count(mid)).toBeGreaterThan(count(far));
  for(const t of data.stems)expect(parts(far).some(s=>s.part===key+"pine"+t.seed+".trunk")).toBe(true);
  expect(count(raw)).toBe(0);expect(count(none)).toBe(0);
 });
});
