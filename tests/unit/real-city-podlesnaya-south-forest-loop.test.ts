import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawPodlesnayaSouthForestLoop as draw,podlesnayaSouthForestLoopBounds as bounds,podlesnayaSouthForestLoopEvidence as e} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9901/podlesnaya-south-forest-loop";
import g from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9901/podlesnaya-south-forest-loop/grounds.generated.json";
import north from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/podlesnaya-forest-access/grounds.generated.json";
const triangles=(key:"sourceBike"|"sourceParkpath"|"sourceFootway")=>Object.values(g.cells).flatMap(c=>c[key]);
function covered(layers:readonly number[][][],[x,z]:readonly number[]){
 return layers.some(tri=>{
  const ds=tri.map(([a,b],i)=>{
   const [c,d]=tri[(i+1)%3]!;
   return (c!-a!)*(z!-b!)-(d!-b!)*(x!-a!);
  });
  return ds.every(q=>q>=-.003)||ds.every(q=>q<=.003);
 });
}
describe("south forest loop from Podlesnaya",()=>{
 it("continues over the archive tile boundary only for equal IDs and never invents a south continuation",()=>{
  expect(e.seams.map(q=>q.id)).toEqual(["4753734","9205150"]);
  for(const seam of e.seams){
   expect(seam.offsetM).toBeCloseTo(.0397,3);
   const surf=triangles(seam.id==="4753734"?"sourceBike":"sourceParkpath");
   const [x,z]=seam.rendered as [number,number];
   for(let i=-12;i<=12;i++)expect(covered(surf,[x,z+i*.025])).toBe(true);
  }
  expect(e.southernSeams.map(q=>q.id)).toEqual(["4753734","17524857","13373223"]);
  expect(e.southernSeams.every(q=>q.gapM>.037&&q.gapM<.042)).toBe(true);
  expect(e.axes.every(q=>q.sourceTile.endsWith("/9900")||q.sourceTile.endsWith("/9901"))).toBe(true);
  const terminal=e.southernSeams[0]!.terminal;
  expect(covered(triangles("sourceBike"),[terminal[0]!,terminal[1]!-2])).toBe(false);
 });
 it("connects the old trailhead and resolves true splits in the emitted surfaces",()=>{
  const northBikes=Object.values(north.cells).flatMap(c=>c.sourceBike),allBike=[...northBikes,...triangles("sourceBike")];
  const join=e.prior.find(r=>r.new==="357944")!.point;
  expect(covered(northBikes,[join[0]!+.3,join[1]!+.4])).toBe(true);
  expect(covered(triangles("sourceBike"),[join[0]!+.25,join[1]!-.45])).toBe(true);
  for(let i=-12;i<=12;i++)expect(covered(allBike,[join[0]!,join[1]!+i*.025])).toBe(true);
  const all=[...allBike,...triangles("sourceParkpath"),...triangles("sourceFootway"),
   ...Object.values(north.cells).flatMap(c=>[...c.sourceParkpath,...c.sourceFootway])];
  for(const j of e.joins)expect(covered(all,j.at),j.a+" to "+j.b).toBe(true);
  expect(e.joins.some(j=>j.a==="4753734"&&j.b==="883857")).toBe(true);
  expect(e.lengthM.bikeSpine).toBeGreaterThan(730);
  expect(e.lengthM.totalBike).toBeGreaterThan(1000);
  expect(e.lengthM.parkAndFoot).toBeGreaterThan(420);
 });
 it("owns its triangles by the 96 m grid and runs in near, mid and far detail modes",()=>{
  for(const [id,c] of Object.entries(g.cells)){
   const [,x,z]=id.match(/^x(-?\d+)-z(-?\d+)$/)!.map(Number);
   for(const [a,b] of Object.values(c).flat(2)){
    expect(a).toBeGreaterThanOrEqual(x!*96-.001);expect(a).toBeLessThanOrEqual((x!+1)*96+.001);
    expect(b).toBeGreaterThanOrEqual(z!*96-.001);expect(b).toBeLessThanOrEqual((z!+1)*96+.001);
   }
  }
  for(const lod of ["near","mid","far"] as const){
   const s=new Survey(lod);
   for(const id of Object.keys(bounds))expect(draw(s,id,true,lod!=="far")).toBe(0);
   const names=s.model().meshes.flatMap(m=>m.surfaces?.map(q=>q.partType)??[]);
   expect(names).toContain("real-cities:sourceBike");
   expect(names).toContain("real-cities:sourceParkpath");
   expect(names).toContain("real-cities:sourceGreen");
  }
  expect(e.groveCount).toBeGreaterThan(100);
 });
});
