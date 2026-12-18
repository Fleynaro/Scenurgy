import {owner as low} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/podlesnaya-east-court/g4714362463";
import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawPodlesnayaEastCourt as draw,podlesnayaEastCourtBounds as bounds,podlesnayaEastCourtEvidence as e,podlesnayaEastCourtOwners as owners} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/podlesnaya-east-court";
import current from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/podlesnaya-east-court/grounds.generated.json";
import prior from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/upper-mulyanska-tower-court/grounds.generated.json";
function covered(layers:readonly number[][][],[x,z]:readonly number[]){
 return layers.some(tri=>{
  const ds=tri.map(([a,b],i)=>{
   const [c,d]=tri[(i+1)%3]!;
   return (c!-a!)*(z!-b!)-(d!-b!)*(x!-a!);
  });
  return ds.every(q=>q>=-.003)||ds.every(q=>q<=.003);
 });
}
describe("east Podlesnaya court",()=>{
 it("continues both forks and recovers only recorded main-road, approach and crosswalk geometry",()=>{
  const old=Object.values(prior.cells).flatMap(c=>c.sourceMain),next=Object.values(current.cells).flatMap(c=>c.sourceMain);
  for(const q of e.priorCuts){
   const [x,z]=q as [number,number];
   expect(covered(old,[x-.02,z-.4])).toBe(true);
   expect(covered(next,[x+.02,z+.4])).toBe(true);
   for(let i=-9;i<=9;i++)expect(covered([...old,...next],[x+i*.006,z+i*.04])).toBe(true);
  }
  expect(e.joins.find(q=>q.a==="16804849"&&q.b==="4802203")?.gap).toBeCloseTo(.07736,4);
  expect(e.joins.find(q=>q.a==="2451985"&&q.b==="6485267")?.gap).toBe(0);
  expect(e.joins.find(q=>q.a==="547639"&&q.b==="16804843")?.gap).toBe(0);
  expect(e.crosswalks).toEqual(["647026","17345315"]);
  expect(e.pavingM2.sourceZebra).toBeGreaterThan(15);
  expect(e.pavingM2.sourceParking).toBeGreaterThan(400);
 });
 it("keeps all four measured parts under their three original owners",()=>{
  expect(new Set(owners.map(q=>q.id)).size).toBe(3);
  expect(owners.filter(q=>q.panoramaMatch).map(q=>q.id)).toEqual(["1580884284","4714358043","4714362463"]);
  expect(owners.flatMap(q=>q.sourceM).length).toBe(4);
  expect(owners[0]!.sourceM.sort()).toEqual([54,75]);
  for(const lod of ["near","mid","far"] as const){
   const s=new Survey(lod);
   expect(Object.keys(bounds).reduce((n,id)=>n+draw(s,id,true,lod!=="far"),0)).toBe(3);
   expect(s.model().meshes.reduce((n,m)=>n+m.indices.length,0)).toBeGreaterThan(600);
  }
  expect(draw(new Survey("far"),undefined,false,false)).toBe(0);
 });

 it("keeps the approved height and survey wall topology for the second pale structure's shallow gable",()=>{
  const detailed=new Survey("near"),archive=new Survey("near");
  const a=low.place(detailed),b=low.place(archive,"archive");
  expect(a.archiveRoofMaxM).toBe(3);expect(a.displayedRoofMaxM).toBe(3);expect(a.exactWallEdges).toBe(b.exactWallEdges);
  expect(a.verifiedPublicStations).toBe(3);
  const tags=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces?.map(v=>v.partType)??[]);
  expect(tags(detailed)).toContain("real-cities:metalRoof");
  expect(tags(archive)).not.toContain("real-cities:metalRoof");
  expect(tags(detailed).every(tag=>!/(entrance|door)/i.test(tag??""))).toBe(true);
 });
});
