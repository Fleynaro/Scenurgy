import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawVodJunctionWalk,vodJunctionWalkCellBounds,vodJunctionWalkSource as data} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/northeast-vodoprovodnaya-junction-walk";
import {drawVodBrickBorder} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/northeast-vodoprovodnaya-brick-border";
const read=(s:Survey,prefix:string)=>s.model().meshes.flatMap(m=>(m.surfaces??[]).filter(q=>q.part.startsWith(prefix)).map(q=>[q,m] as const));
const points=(s:Survey,prefix:string)=>read(s,prefix).flatMap(([q,m])=>Array.from({length:q.indexCount},(_,i)=>m.indices[q.firstIndex+i]!*3).map(i=>[m.positions[i]!,m.positions[i+1]!,m.positions[i+2]!]));
describe("Vodoprovodnaya public continuation to Slobodskaya",()=>{
 it("continues the real source corridor but never overlays the existing junction",()=>{
  expect(data.roads).toEqual([["7678982",111],["16017385",160]]);
  expect(data.existingWalk).toEqual(["1681789",191]);
  expect(data.spanM[1]!-data.spanM[0]!).toBeCloseTo(68.98664,5);
  expect(data.sourceJunction).toEqual([426.778824,324.202945]);
  expect(data.roadOverlapM2).toEqual(0);
  expect(data.pavingM2).toBeGreaterThan(113);
  expect(data.railEndM).toBeLessThan(data.curbEndM-3.5);
 });
 it("joins the real outer sidewalk and curb rather than just the road axis",()=>{
  const prior=new Survey("near"),next=new Survey("near");drawVodBrickBorder(prior);drawVodJunctionWalk(next);
  const a=points(prior,"kondratovo.vodBrickBorder."),b=points(next,"kondratovo.vodJunctionWalk.");
  const pp=data.profile[0]!;
  for(const [p,y] of [[pp.inner,.121],[pp.lip,.097],[pp.outer,.065]] as const)for(const l of [a,b]){
    expect(Math.min(...l.map(d=>Math.hypot(d[0]!-p[0]!,d[1]!-y,d[2]!-p[1]!)))).toBeLessThan(.0002);
  }
  expect(Math.min(...a.map(d=>Math.hypot(d[0]!-data.railJoin[0]!,d[1]!-.892,d[2]!-data.railJoin[1]!)))).toBeLessThan(.03);
 });
 it("draws two physical cells independently; does not inject geometry into other modes",()=>{
  const lod=new Survey("near"),all=drawVodJunctionWalk(lod);
  const ids=Object.keys(vodJunctionWalkCellBounds).sort();expect(ids).toEqual(["x4-z2","x4-z3"]);
  for(const f of Object.keys(all) as (keyof typeof all)[])expect(ids.reduce((n,k)=>n+drawVodJunctionWalk(new Survey("near"),k)[f],0)).toEqual(all[f]);
  expect(all.rail).toBeGreaterThan(24);expect(all.bench).toEqual(1);
  expect(all.apron).toBeGreaterThan(0);
  const x=new Survey("near");drawVodJunctionWalk(x,undefined,true);drawVodJunctionWalk(x,undefined,false,false);
  expect(x.model().meshes).toHaveLength(0);
 });
 it("preserves one publicly photographed seat with two distinct witness headings",()=>{
  expect(data.benchWitnesses.map(v=>v[1])).toEqual([142,147]);
  expect(data.benchAwayFromAxisM).toBeCloseTo(10.16,2);
  expect(Math.hypot(data.placedBench[0]!-data.placedBlock[0]!,data.placedBench[1]!-data.placedBlock[1]!)).toBeGreaterThan(1.8);
  const near=new Survey("near"),far=new Survey("far");drawVodJunctionWalk(near);drawVodJunctionWalk(far);
  expect(read(near,"kondratovo.vodJunctionWalk.bench.seat")).toHaveLength(4);
  expect(read(far,"kondratovo.vodJunctionWalk.bench.seat")).toHaveLength(1);
 });
});