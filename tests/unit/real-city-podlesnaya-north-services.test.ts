import {owner as g4} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/podlesnaya-north-services/g105870067";
import {owner as g2} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/podlesnaya-north-services/g1594676506";
import {owner as g5} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/podlesnaya-north-services/g3747497340";
import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawPodlesnayaNorthServices as draw,podlesnayaNorthServicesBounds as bounds,podlesnayaNorthServicesEvidence as e,podlesnayaNorthServicesOwners as owners} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/podlesnaya-north-services";
import current from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/podlesnaya-north-services/grounds.generated.json";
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
describe("northern Podlesnaya service court",()=>{
 it("continues the mapped road and path cut and leaves real gaps disconnected",()=>{
  for(const [name,q] of [["sourceMain",e.priorCuts.main],["sourceFootway",e.priorCuts.walk]] as const){
   const [x,z]=q as [number,number];
   const old=Object.values(prior.cells).flatMap(c=>c[name]),next=Object.values(current.cells).flatMap(c=>c[name]);
   const at=(n:number):readonly number[]=>name==="sourceMain"?[x+n,z]:[x,z+n];
   expect(covered(old,at(-.41))).toBe(true);
   expect(covered(next,at(.41))).toBe(true);
   for(let i=-9;i<=9;i++)expect(covered([...old,...next],at(i*.04))).toBe(true);
  }
  expect(e.joins.find(q=>q.a==="16804843"&&q.b==="13071321")?.gap).toBe(0);
  expect(e.joins.find(q=>q.a==="16804843"&&q.b==="17229023")?.gap).toBe(0);
  expect(e.joins.find(q=>q.a==="10985866"&&q.b==="6535804")?.gap).toBeGreaterThan(8);
  expect(e.eastRoadEnd[0]).toBeCloseTo(2192.804,3);
  expect(e.pavingM2.sourceParking).toBeGreaterThan(650);
 });
 it("keeps all seven measured parts under their six original owners",()=>{
  expect(new Set(owners.map(q=>q.id)).size).toBe(6);
  expect(owners.filter(q=>q.panoramaMatch).map(q=>q.id)).toEqual(["105887947","1594676506","105870067","3747497340"]);
  expect(owners.flatMap(q=>q.sourceM).length).toBe(7);
  expect(owners[2]!.sourceM.sort()).toEqual([6,9]);
  const rendered=new Survey("near");draw(rendered);
  expect(rendered.model().meshes.some(m=>m.material==="real-cities:storeOrange")).toBe(true);
  for(const lod of ["near","mid","far"] as const){
   const s=new Survey(lod);
   expect(Object.keys(bounds).reduce((n,id)=>n+draw(s,id,true,lod!=="far"),0)).toBe(6);
   expect(s.model().meshes.reduce((n,m)=>n+m.indices.length,0)).toBeGreaterThan(650);
  }
  expect(draw(new Survey("far"),undefined,false,false)).toBe(0);
 });

 it("refines only the three view-backed exteriors, keeping exact caps and avoiding inferred entry points",()=>{
  const models:[typeof g4|typeof g2|typeof g5,number,string,number][]=[
   [g4,27,"northResidentialGlazing",3],
   [g2,9,"surveyedConcreteJoint",3],
   [g5,2,"surveyedDarkFlatCornice",3],
  ];
  for(const [owner,h,tag,count] of models){
   const f=new Survey("near"),a=new Survey("near");
   const seen=owner.place(f),prior=owner.place(a,"archive");
   expect(seen.archiveRoofMaxM).toBe(h);expect(seen.displayedRoofMaxM).toBe(h);
   expect(seen.exactWallEdges).toBe(prior.exactWallEdges);
   expect(seen.verifiedPublicStations).toBe(count);
   const tags=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces?.map(v=>v.partType)??[]);
   expect(tags(f)).toContain("real-cities:"+tag);
   expect(tags(a)).not.toContain("real-cities:"+tag);
   expect(tags(f).every(tag=>!/(entrance|door)/i.test(tag??""))).toBe(true);
  }
  const main=new Survey("near"),far=new Survey("far"),distant=new Survey("near","mid",true);
  g4.place(main);g4.place(far);g4.place(distant);
  const tris=(s:Survey)=>s.model().meshes.reduce((n,m)=>n+m.indices.length,0);
  expect(tris(far)).toBeLessThan(tris(main)*.64);
  expect(tris(distant)).toBe(tris(far));
 });
});
