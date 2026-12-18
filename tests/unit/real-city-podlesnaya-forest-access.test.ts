import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawPodlesnayaForestAccess as draw,podlesnayaForestAccessBounds as bounds,podlesnayaForestAccessEvidence as e,podlesnayaForestAccessOwners as owners} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/podlesnaya-forest-access";
import current from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/podlesnaya-forest-access/grounds.generated.json";
import prior from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/podlesnaya-east-court/grounds.generated.json";
function covered(layers:readonly number[][][],[x,z]:readonly number[]){
 return layers.some(tri=>{
  const ds=tri.map(([a,b],i)=>{
   const [c,d]=tri[(i+1)%3]!;
   return (c!-a!)*(z!-b!)-(d!-b!)*(x!-a!);
  });
  return ds.every(q=>q>=-.003)||ds.every(q=>q<=.003);
 });
}
describe("Podlesnaya east forest access",()=>{
 it("ties the real cycle route and resumed footways together without inventing centre-line joins",()=>{
  const old=Object.values(prior.cells).flatMap(c=>c.sourceFootway),next=Object.values(current.cells).flatMap(c=>c.sourceFootway);
  for(const q of [e.priorCuts.foot,e.priorCuts.trail]){
   const [x,z]=q as [number,number];
   expect(covered(old,[x-.41,z])).toBe(true);
   expect(covered(next,[x+.41,z])).toBe(true);
   for(let i=-9;i<=9;i++)expect(covered([...old,...next],[x+i*.04,z+i*.003])).toBe(true);
  }
  expect(e.joins.find(q=>q.a==="8907574"&&q.b==="5769428")?.at).toEqual(e.priorCuts.bikeJoin);
  for(const [a,b] of [["8907574","13405708"],["13405708","13725866"],["13725866","17562524"],["9571549","13405707"]])
   expect(e.joins.find(q=>q.a===a&&q.b===b)?.gap).toBe(0);
  expect(e.joins.find(q=>q.a==="5420861"&&q.b==="5769428")?.gap).toBeCloseTo(.09,2);
  expect(e.lengthM.bike).toBeCloseTo(337.8,1);
  expect(e.pavingM2.sourceParkpath).toBeGreaterThan(900);
  expect(e.groveCount).toBeGreaterThan(50);
 });
 it("places the only complete six-meter archive envelope, no invented building or panorama details",()=>{
  expect(owners).toHaveLength(1);
  expect(owners[0]?.id).toBe("105872512");
  expect(owners[0]?.sourceM).toEqual([6]);
  expect(owners[0]?.panoramaMatch).toBe(false);
  for(const lod of ["near","mid","far"] as const){
   const s=new Survey(lod);
   expect(Object.keys(bounds).reduce((n,id)=>n+draw(s,id,true,lod!=="far"),0)).toBe(1);
   expect(s.model().meshes.reduce((n,m)=>n+m.indices.length,0)).toBeGreaterThan(1200);
  }
 });
});
