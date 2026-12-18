import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawVstrechnayaForestEdge,vstrechnayaForestEdgeBounds,vstrechnayaForestEdgeEvidence as e,vstrechnayaForestEdgeOwners as owners} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9902/vstrechnaya-forest-edge";
import current from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9902/vstrechnaya-forest-edge/grounds.generated.json";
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

describe("Vstrechnaya source geometry",()=>{
 it("continues the exact existing approach endpoint without owning its axis a second time",()=>{
  const existing=prior.axes.find(q=>q.id==="2266952"&&q.tile==="15/21493/9902")!;
  expect(e.priorSeam).toEqual(existing.axis.at(-1));
  expect(e.axes.find(q=>q.id==="555816")!.axis[0]).toEqual(e.priorSeam);
  expect(e.axes.some(q=>q.id==="2266952")).toBe(false);
  const oldRoad=Object.values(prior.cells).flatMap(c=>c.sourceAccess);
  const newRoad=Object.values(current.cells).flatMap(c=>[...c.sourceMain,...c.sourceBranch,...c.sourceAccess]);
  const [x,z]=e.priorSeam as [number,number];
  expect(covered(oldRoad,[x-.6,z])).toBe(true);
  expect(covered(newRoad,[x+.6,z])).toBe(true);
  // Dense samples cross the original road-end mesh plane, rather than merely
  // comparing two resident centreline JSON records.
  for(let i=-14;i<=14;i++)expect(covered([...oldRoad,...newRoad],[x+i*.04,z])).toBe(true);
  for(const [a,b] of [["555816","954018"],["954018","12839959"],["319233","17633496"],["4829745","16804849"]])
   expect(e.joins.find(q=>q.a===a&&q.b===b)?.lateralM).toBeLessThan(.003);
  expect(e.gapMainBranchM).toBeCloseTo(.1776,4);
  expect(e.joins.some(q=>q.a==="18948570"&&q.b==="16804849")).toBe(false);
  expect(e.axes.find(q=>q.id==="1552706")!.roadClass).toBe("10_pedestrian");
  expect(e.pavingM2.sourceMain).toBeGreaterThan(2400);
  expect(e.pavingM2.sourceFootway).toBeGreaterThan(500);
 });
 it("places eight exact owners once in their whole-group game cells in all LODs",()=>{
  const ids=Object.keys(vstrechnayaForestEdgeBounds);
  expect(new Set(owners.map(q=>q.id)).size).toBe(8);
  expect(owners.filter(q=>q.panoramaMatch).map(q=>q.id)).toEqual(["6083674239","1580888864"]);
  expect(owners.every(q=>q.sourceM.every(h=>[3,5,6].includes(h!))&&ids.includes(q.ownerCell))).toBe(true);
  for(const lod of ["near","mid","far"] as const){
   const s=new Survey(lod);
   expect(ids.map(id=>drawVstrechnayaForestEdge(s,id,true,lod!=="far")).reduce((a,b)=>a+b,0)).toBe(8);
   expect(s.model().meshes.reduce((n,m)=>n+m.indices.length,0)).toBeGreaterThan(1100);
  }
  expect(drawVstrechnayaForestEdge(new Survey("far"),undefined,false,false)).toBe(0);
 });
});
