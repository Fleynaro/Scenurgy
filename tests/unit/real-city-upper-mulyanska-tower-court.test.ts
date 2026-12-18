import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawUpperMulyanskaTowerCourt as draw,upperMulyanskaTowerCourtBounds as bounds,upperMulyanskaTowerCourtEvidence as e,upperMulyanskaTowerCourtOwners as owners} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/upper-mulyanska-tower-court";
import current from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/upper-mulyanska-tower-court/grounds.generated.json";
import prior from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/vstrechnaya-mulyanska-block/grounds.generated.json";
function covered(layers:readonly number[][][],[x,z]:readonly number[]){
 return layers.some(tri=>{
  const ds=tri.map(([a,b],i)=>{
   const [c,d]=tri[(i+1)%3]!;
   return (c!-a!)*(z!-b!)-(d!-b!)*(x!-a!);
  });
  return ds.every(q=>q>=-.003)||ds.every(q=>q<=.003);
 });
}
describe("upper Second Mulyanskaya tower court",()=>{
 it("continues the source tracks without hiding the proven fork or actual small branch offset",()=>{
  for(const [name,oldName,q] of [["sourceMain","sourceMain",e.priorCuts.main],["sourceFootway","sourceFootway",e.priorCuts.path],["sourceCourtWalk","sourceTrail",e.priorCuts.trail]] as const){
   const [x,z]=q as [number,number];
   const old=Object.values(prior.cells).flatMap(c=>c[oldName]),next=Object.values(current.cells).flatMap(c=>c[name]);
   expect(covered(old,[x-.15,z-.35])).toBe(true);
   expect(covered(next,[x+.15,z+.35])).toBe(true);
   for(let i=-9;i<=9;i++)expect(covered([...old,...next],[x+i*.016,z+i*.04])).toBe(true);
  }
  expect(e.joins.find(q=>q.a==="16804849"&&q.b==="16819621")?.gap).toBe(0);
  expect(e.joins.find(q=>q.a==="16804849"&&q.b==="4761804")?.gap).toBeCloseTo(.0121,4);
  expect(e.uses.filter(q=>q.kind.startsWith("urban-")).map(q=>q.id)).toEqual(["1966303","215363","1966296"]);
 });
 it("honours the candidate budget in full district without changing road layers or source dimensions",()=>{
  const rich=new Survey("mid"),compact=new Survey("mid","mid",true);
  draw(rich);draw(compact);
  const a=rich.model(),b=compact.model(),triangles=(m:typeof a)=>m.meshes.reduce((n,r)=>n+r.indices.length/3,0);
  expect(triangles(b)).toBeLessThan(triangles(a)*.58);
  expect(b.size).toEqual(a.size);
  const roads=(m:typeof a)=>m.meshes.flatMap(r=>r.surfaces??[]).filter(r=>r.part.includes("sourceMain"));
  expect(roads(b).map(r=>r.part)).toEqual(roads(a).map(r=>r.part));
 });
 it("keeps all ten archival parts under four and only four whole building owners",()=>{
  expect(new Set(owners.map(q=>q.id)).size).toBe(4);
  expect(owners.filter(q=>q.panoramaMatch).map(q=>q.id)).toEqual(["57230872","7004502630"]);
  expect(owners.flatMap(q=>q.sourceM).length).toBe(10);
  expect(owners[0]!.sourceM.sort()).toEqual([48,54]);
  expect(owners[1]!.sourceM.sort()).toEqual([36,39,48,48,51,54]);
  for(const lod of ["near","mid","far"] as const){
   const s=new Survey(lod);
   expect(Object.keys(bounds).reduce((n,id)=>n+draw(s,id,true,lod!=="far"),0)).toBe(4);
   const n=s.model().meshes.reduce((n,m)=>n+m.indices.length,0);
   expect(n).toBeGreaterThan(lod==="far"?500:1800);
  }
  expect(draw(new Survey("far"),undefined,false,false)).toBe(0);
 });
});
