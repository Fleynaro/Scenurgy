import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawVstrechnayaMulyanskaBlock as draw,vstrechnayaMulyanskaBlockBounds as bounds,vstrechnayaMulyanskaBlockEvidence as e,vstrechnayaMulyanskaBlockOwners as owners} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/vstrechnaya-mulyanska-block";
import current from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/vstrechnaya-mulyanska-block/grounds.generated.json";
import prior from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9901/vstrechnaya-north-forest/grounds.generated.json";

function covered(layers:readonly number[][][],[x,z]:readonly number[]){
 return layers.some(tri=>{
  const ds=tri.map(([a,b],i)=>{
   const [c,d]=tri[(i+1)%3]!;
   return (c!-a!)*(z!-b!)-(d!-b!)*(x!-a!);
  });
  return ds.every(q=>q>=-.003)||ds.every(q=>q<=.003);
 });
}
describe("Vstrechnaya and Second Mulyanskaya source block",()=>{
 it("continues the source road and path surfaces at the neighboring layer's terminal seam",()=>{
  for(const [name,q] of [["sourceMain",e.previousMainEnd],["sourceFootway",e.previousWalkEnd]] as const){
   const [x,z]=q as [number,number];
   const old=Object.values(prior.cells).flatMap(c=>c[name]),next=Object.values(current.cells).flatMap(c=>c[name]);
   expect(covered(old,[x-.16,z-.46])).toBe(true);
   expect(covered(next,[x+.16,z+.46])).toBe(true);
   for(let i=-12;i<=12;i++)expect(covered([...old,...next],[x+i*.016,z+i*.05])).toBe(true);
  }
  expect(e.mainTileGapM).toBeCloseTo(.0397,4);
  expect(e.walkTileGapM).toBeCloseTo(.0397,4);
  for(const [a,b] of [["16804849","974483"],["16804849","13484142"],["5588208","18213844"],["9327602","4781079"]])
   expect(e.joins.find(q=>q.a===a&&q.b===b)?.gap).toBe(0);
  expect(e.pavingM2.sourceMain).toBeGreaterThan(1500);
 });
 it("places 20 measured envelopes once on their unique cells and only one as panorama-confirmed",()=>{
  expect(new Set(owners.map(q=>q.id)).size).toBe(20);
  expect(owners.filter(q=>q.panoramaMatch).map(q=>q.id)).toEqual(["2029437336"]);
  expect(owners.every(q=>q.sourceM.every(h=>[3,4,5,6].includes(h!))&&q.ownerCell in bounds)).toBe(true);
  for(const lod of ["near","mid","far"] as const){
   const s=new Survey(lod);
   expect(Object.keys(bounds).reduce((n,id)=>n+draw(s,id,true,lod!=="far"),0)).toBe(20);
   const geometry=s.model().meshes.reduce((n,m)=>n+m.indices.length,0);
   expect(geometry).toBeGreaterThan(lod==="far"?750:1400);
  }
  expect(draw(new Survey("far"),undefined,false,false)).toBe(0);
 });
});
