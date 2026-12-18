import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {northwestHousing as owners} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
import {WestStoreObservation as west,drawWestStoreRoof,drawWestStoreWall} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/stroiteley-observed-storefronts/west-3908399380";
import {EastStoreObservation as east,drawEastStoreWall} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/stroiteley-observed-storefronts/east-1662998421";
import type {ShopWall} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/stroiteley-observed-storefronts/surface";
function facade(w:number[]):ShopWall{expect(w).toHaveLength(6);return [w[0]!,w[1]!,w[2]!,w[3]!,w[4]!,w[5]!];}
function square([a,b,c,d,e,f]:readonly number[]){return Math.abs((c!-a!)*(f!-b!)-(d!-b!)*(e!-a!))/2;}
describe("Authenticated photo-mapped Stroiteley storefronts",()=>{
 it("uses the precise surveyed western roof outline while keeping the landing local",()=>{
  const g=owners[west.id]!,s=new Survey("near");
  const area=g.tops.filter(t=>t[0]===5).reduce((sum,p)=>sum+square(p.slice(1)),0);
  expect(drawWestStoreRoof(s,west.id,[750,1270])).toBe(true);
  let measure=0;
  for(const m of s.model().meshes)for(const r of m.surfaces??[]){
   if(!r.part.endsWith(".roof"))continue;
   for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i+=3)measure+=square([0,1,2].flatMap(j=>{const x=m.indices[i+j]!*3;return[m.positions[x]!,m.positions[x+2]!];}));
  }
  expect(measure).toBeCloseTo(area,3);
  const a=facade(g.walls[2]!);
  expect(drawWestStoreWall(s,west.id,2,a,[750,1270])).toBe(true);
  expect(s.model().meshes.some(m=>m.surfaces?.some(r=>r.part.endsWith(".landing")))).toBe(true);
  expect(drawWestStoreWall(s,east.id,2,a,[0,0])).toBe(false);
 });
 it("only replaces the observed public loading side, without another imaginary shop entrance",()=>{
  const g=owners[east.id]!,s=new Survey("near"),a=facade(g.walls[0]!);
  expect(drawEastStoreWall(s,east.id,0,a,[0,0])).toBe(true);
  expect(drawEastStoreWall(s,east.id,2,a,[0,0])).toBe(false);
  const all=s.model().meshes.flatMap(m=>m.surfaces??[]).map(r=>r.part);
  expect(all.some(s=>s.endsWith(".greenLoadingDoor"))).toBe(true);
  expect(all.some(s=>s.includes("Entrance"))).toBe(false);
  expect(new Set(west.refs).size).toBe(2);expect(new Set(east.refs).size).toBe(2);
 });
});
