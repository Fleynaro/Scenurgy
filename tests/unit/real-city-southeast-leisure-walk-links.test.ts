import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSoutheastLeisureWalkLinks as draw,southeastLeisureWalkLinksBounds as bounds,southeastLeisureWalkLinksEvidence as e} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9902/southeast-leisure-walk-links";
import g from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9902/southeast-leisure-walk-links/grounds.generated.json";
import prior from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9902/southeast-leisure-pavilions/grounds.generated.json";

function covered(layers:readonly number[][][],[x,z]:readonly number[]){
 return layers.some(tri=>{
  const ds=tri.map(([a,b],i)=>{
   const [c,d]=tri[(i+1)%3]!;
   return (c!-a!)*(z!-b!)-(d!-b!)*(x!-a!);
  });
  return ds.every(q=>q>=-.003)||ds.every(q=>q<=.003);
 });
}
describe("southeast leisure park walk links",()=>{
 it("continues five original axes between the old path branches without inserting a guessed stair",()=>{
  const existing=Object.values(prior.cells).flatMap(c=>c.sourceFootway),current=Object.values(g.cells).flat();
  expect(e.axes.map(r=>r.id)).toEqual(["13920195","5616856","1397587","5616855","10056641"]);
  expect(e.unmodeledStairs.map(r=>r.id)).toEqual(["9172149","13328757"]);
  expect(e.lengthM).toBeCloseTo(46.189,3);
  expect(e.areaM2).toBeCloseTo(62.896,3);
  expect(e.near[1]?.axisGapM).toBeCloseTo(.0895,3);
  for(const join of e.joins)expect(covered([...existing,...current],join.at),join.a+" "+join.b).toBe(true);
  for(const axis of e.axes)for(let i=1;i<axis.axis.length;i++){
   const [x,z]=axis.axis[i-1]!,[a,b]=axis.axis[i]!;
   for(let j=0;j<=10;j++){
    const f=j/10;
    expect(covered([...existing,...current],[x!*(1-f)+a!*f,z!*(1-f)+b!*f]),axis.id).toBe(true);
   }
  }
  expect(covered(current,e.unmodeledStairs[0]!.landing)).toBe(true);
  expect(covered(current,[1462.2,420.8])).toBe(false);
 });
 it("keeps triangles in their 96m tiles and adds no owner",()=>{
  expect(Object.keys(bounds)).toEqual(["x14-z4","x15-z4"]);
  for(const [id,tris] of Object.entries(g.cells)){
   const [,x,z]=id.match(/^x(-?\d+)-z(-?\d+)$/)!.map(Number);
   for(const [a,b] of tris.flat()){
    expect(a).toBeGreaterThanOrEqual(x!*96-.001);expect(a).toBeLessThanOrEqual((x!+1)*96+.001);
    expect(b).toBeGreaterThanOrEqual(z!*96-.001);expect(b).toBeLessThanOrEqual((z!+1)*96+.001);
   }
  }
  const f=new Survey("near");
  for(const id of Object.keys(bounds))expect(draw(f,id)).toBe(0);
  expect(f.model().meshes.flatMap(m=>m.surfaces?.map(q=>q.partType)??[]))
   .toContain("real-cities:archiveLeisureWalkLink");
 });
});
