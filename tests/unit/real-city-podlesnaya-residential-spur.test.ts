import {owner as long} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/podlesnaya-residential-spur/g1594679186";
import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawPodlesnayaResidentialSpur as draw,podlesnayaResidentialSpurBounds as bounds,podlesnayaResidentialSpurEvidence as e,podlesnayaResidentialSpurOwners as owners} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/podlesnaya-residential-spur";
import current from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/podlesnaya-residential-spur/grounds.generated.json";
import prior from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/podlesnaya-north-services/grounds.generated.json";
function covered(layers:readonly number[][][],[x,z]:readonly number[]){
 return layers.some(tri=>{
  const ds=tri.map(([a,b],i)=>{
   const [c,d]=tri[(i+1)%3]!;
   return (c!-a!)*(z!-b!)-(d!-b!)*(x!-a!);
  });
  return ds.every(q=>q>=-.003)||ds.every(q=>q<=.003);
 });
}
describe("northern Podlesnaya residential spur",()=>{
 it("continues the mapped road and path cut and leaves true gaps intact",()=>{
  for(const [name,q] of [["sourceAccess",e.priorCuts.road],["sourceFootway",e.priorCuts.walk]] as const){
   const [x,z]=q as [number,number];
   const old=Object.values(prior.cells).flatMap(c=>c[name]),next=Object.values(current.cells).flatMap(c=>c[name]);
   expect(covered(old,[x,z-.32])).toBe(true);
   expect(covered(next,[x,z+.32])).toBe(true);
   for(let i=-9;i<=9;i++)expect(covered([...old,...next],[x,z+i*.035])).toBe(true);
  }
  expect(e.joins.find(q=>q.a==="6535804"&&q.b==="14839426")?.gap).toBe(0);
  expect(e.joins.find(q=>q.a==="14839426"&&q.b==="6621315")?.gap).toBe(0);
  expect(e.joins.find(q=>q.a==="14839426"&&q.b==="14158472")?.gap).toBeCloseTo(.06,3);
  expect(e.pavingM2.sourceParking).toBeGreaterThan(300);
 });
 it("uses whole measured groups and the official budget for facade detail in full-map previews",()=>{
  expect(owners.map(q=>q.id)).toEqual(["105888875","2062858594","1594679186"]);
  expect(owners.filter(q=>q.panoramaMatch).map(q=>q.id)).toEqual(["105888875","2062858594","1594679186"]);
  expect(owners.flatMap(q=>q.sourceM)).toEqual([48,48,27]);
  function count(s:Survey){return s.model().meshes.reduce((n,m)=>n+m.indices.length,0);}
  const full=new Survey("near"),limited=new Survey("near","mid",true);
  expect(draw(full)).toBe(3);expect(draw(limited)).toBe(3);
  expect(full.model().meshes.some(m=>m.surfaces?.some(q=>q.part.includes("circularShade")))).toBe(true);
  expect(limited.model().meshes.some(m=>m.surfaces?.some(q=>q.part.includes("circularShade")))).toBe(false);
  expect(count(limited)).toBeLessThan(count(full)*.72);
  for(const lod of ["near","mid","far"] as const){
   const s=new Survey(lod);
   expect(Object.keys(bounds).reduce((n,id)=>n+draw(s,id,true,lod!=="far"),0)).toBe(3);
  }
 });

 it("applies the photographed finish to the east-facing projections, not guessed floorplan geometry",()=>{
  const a=new Survey("near"),b=new Survey("far"),raw=new Survey("near");
  const exact=long.place(a),source=long.place(raw,"archive");long.place(b);
  expect(exact.archiveRoofMaxM).toBe(27);expect(exact.displayedRoofMaxM).toBe(27);
  expect(exact.exactWallEdges).toBe(42);expect(source.exactWallEdges).toBe(42);
  expect(exact.verifiedPublicStations).toBe(4);
  const tags=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces?.map(v=>v.partType)??[]);
  expect(tags(a)).toContain("real-cities:verifiedSpurLoggiaSill");
  expect(tags(a).filter(tag=>tag==="real-cities:verifiedSpurLoggiaSill")).toHaveLength(63);
  expect(tags(b)).toContain("real-cities:verifiedSpurLoggiaPanel");
  expect(tags(b)).not.toContain("real-cities:verifiedSpurMullion");
  expect(tags(raw)).not.toContain("real-cities:verifiedSpurOchreMasonry");
 });
});
