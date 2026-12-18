import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {owner as blue} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/second-mulyanska-north-side-approach/g4713984073";
import {owner as light} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9901/vstrechnaya-north-forest/g1580093514";
import {drawSecondMulyanskaNorthSideApproach as draw,secondMulyanskaNorthSideApproachBounds as bounds,secondMulyanskaNorthSideApproachOwners as owners,secondMulyanskaNorthSideApproachEvidence as e} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/second-mulyanska-north-side-approach";
import g from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/second-mulyanska-north-side-approach/grounds.generated.json";
import corner from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/upper-mulyanska-public-corner/grounds.generated.json";
function covered(layers:readonly number[][][],[x,z]:readonly number[]){
 return layers.some(tri=>{
  const ds=tri.map(([a,b],i)=>{
   const [c,d]=tri[(i+1)%3]!;
   return (c!-a!)*(z!-b!)-(d!-b!)*(x!-a!);
  });
  return ds.every(q=>q>=-.003)||ds.every(q=>q<=.003);
 });
}
describe("north side approach at Second Mulyanskaya",()=>{
 it("ties the real approach into the existing physical surface, without inventing a network junction",()=>{
  const paved=Object.values(g.cells).flatMap(c=>c.sourceSideAccess);
  const old=Object.values(corner.cells).flatMap(c=>c.sourceRoad);
  expect(e.axes.map(r=>r.id)).toEqual(["2510102","14304317"]);
  expect(e.joins.nearExistingM).toBeCloseTo(.0804,3);
  const [x,z]=e.joins.accessStart as [number,number];
  expect(covered(old,[x,z])).toBe(true);
  for(let i=0;i<15;i++)expect(covered([...old,...paved],[x+i*.20,z+i*.0235])).toBe(true);
  expect(covered(paved,e.joins.native)).toBe(true);
  expect(e.pavingM2.sourceSideFootway).toBeGreaterThan(10);
 });
 it("shows only the supported exterior detail over the original shapes",()=>{
  const cases=[
   [blue,3,4,"mulyanskaPavilionWhiteFrame"],
   [light,6,2,"vstrechnayaVerifiedLightCladding"],
  ] as const;
  const tags=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces?.map(v=>v.partType)??[]);
  for(const [owner,h,count,tag] of cases){
   const s=new Survey("near"),a=new Survey("near"),v=owner.place(s),raw=owner.place(a,"archive");
   expect(v.archiveRoofMaxM).toBe(h);expect(v.displayedRoofMaxM).toBe(h);
   expect(v.verifiedPublicStations).toBe(count);expect(v.exactWallEdges).toBe(raw.exactWallEdges);
   expect(tags(s)).toContain("real-cities:"+tag);expect(tags(a)).not.toContain("real-cities:"+tag);
   expect(tags(s).every(q=>!/(entrance|door)/i.test(q??""))).toBe(true);
  }
  expect(owners[0]?.ownerCell).toBe("x19-z17");
  for(const lod of ["near","mid","far"] as const){
   const s=new Survey(lod);
   expect(Object.keys(bounds).reduce((n,id)=>n+draw(s,id,true,lod!=="far"),0)).toBe(1);
  }
 });
});
