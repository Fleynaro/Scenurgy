import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawEastCivicCourtBranches as draw,eastCivicCourtBranchesBounds as bounds,eastCivicCourtBranchesEvidence as e} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-civic-court-branches";
import g from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-civic-court-branches/grounds.generated.json";
import street from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/river-west-streetfront/streetfront.generated.json";
import crossing from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/river-west-streetfront/east-through-crossing.generated.json";
import neighbors from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/river-west-neighborhood/neighborhood.generated.json";
import earlier from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-civic-sidewalk-network/grounds.generated.json";
import {eastCourt} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/river-west-streetfront/court";

function covered(tris:readonly number[][][],[x,z]:readonly number[],tolerance=.003){
 return tris.some(tri=>{
  const ds=tri.map(([a,b],i)=>{
   const [c,d]=tri[(i+1)%3]!;
   return (c!-a!)*(z!-b!)-(d!-b!)*(x!-a!);
  });
  return ds.every(q=>q>=-tolerance)||ds.every(q=>q<=tolerance);
 });
}
type Existing={cells:Record<string,Record<string,number[][][]>>};
function existing(source:unknown,keys:readonly string[]){
 return Object.values((source as Existing).cells).flatMap(c=>keys.flatMap(k=>c[k]??[]));
}
const scale=(t:number[][])=>t.map(v=>v.map(q=>q/1000));
describe("eastern civic courtyard branches",()=>{
 it("follows the exact archive ranges and remains walkable across old and new paved surfaces",()=>{
  const current=Object.values(g.cells).flatMap(c=>Object.values(c).flat());
  const old=[
   ...existing(street,["road","walk"]),...existing(crossing,["approach","white","yellow"]),
   ...existing(neighbors,["road","walk"]),
  ].map(scale).concat(Object.values(earlier.cells).flat());
  expect(e.source.axes.map(q=>q.id)).toEqual(["18371591","18935258","5923371","10074458","1705188","18385541","2764297"]);
  expect(e.source.axes[0]!.archiveVertexRange).toEqual([11,20]);
  expect(e.source.axes.filter(x=>x.kind==="access").map(x=>x.id)).toEqual(["2764297"]);
  expect(e.lengthM).toBeGreaterThan(337);
  expect(e.pavingM2).toBeGreaterThan(470);
  expect(e.contacts).toHaveLength(13);
  for(const contact of e.contacts){
   expect(contact.offsetM,contact.from+" "+contact.to).toBeLessThan(.15);
   expect(covered([...old,...current],contact.at)).toBe(true);
  }
  for(const axis of e.source.axes)for(let i=1;i<axis.points.length;i++){
   const [x,z]=axis.points[i-1]!,[a,b]=axis.points[i]!;
   for(let j=0;j<=16;j++){
    const f=j/16;
    expect(covered([...old,...current],[x!*(1-f)+a!*f,z!*(1-f)+b!*f]),axis.id).toBe(true);
   }
  }
  for(const t of current){
   const x=t.reduce((a,p)=>a+p[0]!/3,0),z=t.reduce((a,p)=>a+p[1]!/3,0);
   expect(covered(old,[x,z],1e-9)).toBe(false);
   const p=eastCourt.pad.map(a=>[...a]);
   expect(covered([[p[0]!,p[1]!,p[2]!],[p[0]!,p[2]!,p[3]!]],[x,z])).toBe(false);
  }
 });
 it("partitions cleanly by 96 m cell and emits only the shared sidewalk material",()=>{
  expect(Object.keys(bounds)).toEqual(["x11-z11","x12-z11"]);
  for(const [id,patches] of Object.entries(g.cells)){
   const tris=Object.values(patches).flat();
   const [,x,z]=id.match(/^x(-?\d+)-z(-?\d+)$/)!.map(Number);
   for(const [a,b] of tris.flat()){
    expect(a).toBeGreaterThanOrEqual(x!*96-.001);expect(a).toBeLessThanOrEqual((x!+1)*96+.001);
    expect(b).toBeGreaterThanOrEqual(z!*96-.001);expect(b).toBeLessThanOrEqual((z!+1)*96+.001);
   }
  }
  for(const lod of ["near","mid","far"] as const){
   const f=new Survey(lod);
   for(const id of Object.keys(bounds))expect(draw(f,id)).toBe(0);
   expect(f.model().meshes.flatMap(m=>m.surfaces?.map(q=>q.partType)??[]))
    .toEqual(expect.arrayContaining(["real-cities:archiveCourtFootway","real-cities:archiveLocalCourtAccess"]));
  }
 });
});
