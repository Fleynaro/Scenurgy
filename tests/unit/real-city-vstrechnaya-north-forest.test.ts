import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawVstrechnayaNorthForest as draw,vstrechnayaNorthForestBounds as bounds,vstrechnayaNorthForestEvidence as e,vstrechnayaNorthForestOwners as owners} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9901/vstrechnaya-north-forest";
import current from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9901/vstrechnaya-north-forest/grounds.generated.json";
import prior from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9902/vstrechnaya-forest-edge/grounds.generated.json";

function covered(layers:readonly number[][][],[x,z]:readonly number[]){
 return layers.some(tri=>{
  const ds=tri.map(([a,b],i)=>{
   const [c,d]=tri[(i+1)%3]!;
   return (c!-a!)*(z!-b!)-(d!-b!)*(x!-a!);
  });
  return ds.every(q=>q>=-.003)||ds.every(q=>q<=.003);
 });
}
describe("northern Vstrechnaya source continuation",()=>{
 it("continues both road surfaces at the package boundary and reconciles only the source tile rounding",()=>{
  const [x,z]=current.previousMainCut as [number,number];
  const old=Object.values(prior.cells).flatMap(c=>c.sourceMain),next=Object.values(current.cells).flatMap(c=>c.sourceMain);
  for(let i=-12;i<=12;i++)expect(covered([...old,...next],[x,z+i*.06])).toBe(true);
  const oldWalk=Object.values(prior.cells).flatMap(c=>c.sourceFootway),nextWalk=Object.values(current.cells).flatMap(c=>c.sourceFootway);
  expect(covered(oldWalk,[e.previousWalkEnd[0]!-.033,e.previousWalkEnd[1]!-.55])).toBe(true);
  expect(covered(nextWalk,[e.previousWalkEnd[0]!+.09,e.previousWalkEnd[1]!+.55])).toBe(true);
  expect(e.mainTileGapM).toBeLessThan(.045);
  expect(e.walkTileGapM).toBeLessThan(.045);
  expect(e.joins.find(q=>q.a==="16804849"&&q.b==="587288")?.gap).toBe(0);
  expect(e.joins.find(q=>q.a==="5588208"&&q.b==="684308")?.at).toBeNull();
  expect(e.pavingM2.sourceMain).toBeGreaterThan(4900);
  expect(e.pavingM2.sourceMarking).toBeGreaterThan(8);
 });
 it("places the three exact owners once, keeping the wooded section quiet",()=>{
  expect(owners.map(q=>q.id)).toEqual(["1624798629","1580093514","1624802769"]);
  expect(owners.flatMap(q=>q.sourceM)).toEqual([5,6,4]);
  expect(owners.filter(q=>q.panoramaMatch).length).toBe(2);
  for(const lod of ["near","mid","far"] as const){
   const s=new Survey(lod);
   expect(Object.keys(bounds).reduce((n,id)=>n+draw(s,id,true,lod!=="far"),0)).toBe(3);
   expect(s.model().meshes.reduce((n,m)=>n+m.indices.length,0)).toBeGreaterThan(1800);
  }
  expect(draw(new Survey("far"),undefined,false,false)).toBe(0);
 });
});
