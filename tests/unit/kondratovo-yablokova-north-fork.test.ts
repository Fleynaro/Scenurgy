import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {northeastExpansionCellBounds,drawNortheastExpansion}
 from "../../asset-packs/real-cities/perm/kondratovo/chunks/northeast-expansion";
import {yablokovaNorthForkEvidence as evidence,yablokovaNorthForkMetrics as metrics,yablokovaNorthForkCards as cards,
 yablokovaNorthForkBounds as bounds,drawYablokovaNorthForkSurfaces as drawSurfaces,drawYablokovaNorthForkHouses as drawHouses}
 from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9899/northeast-yablokova-north-fork";

describe("source-owned Yablokova north fork",()=>{
 it("continues both clipped axes across the two original source pages, then joins at the actual junction",()=>{
  expect(evidence.roads["7678982"].vertices[0]).toEqual([1162.3905,1864.1321]);
  expect(evidence.roads["7940052"].vertices).toContainEqual([1230.2806,2007.6327]);
  expect(evidence.roads["7940052"].vertices.at(-1)).toEqual([1409.5738,2104.1754]);
  expect(evidence.roads["10014950"].vertices[0]).toEqual([1409.5738,2104.1754]);
  expect(evidence.roads["18026036"].vertices.at(-1)).toEqual([1433.0602,2075.6315]);
  expect(metrics.axisOnlyM).toBeGreaterThan(10);
  expect(metrics.axisClearanceM).toBeGreaterThan(.1);
  // A short invented asphalt block between two known/unknown width transitions
  // looks like a real forecourt. The smallest remaining internal span must
  // exceed twice the schematic width.
  expect(metrics.minInteriorPavedM??Infinity).toBeGreaterThanOrEqual(13);
  expect(evidence.roads["12052608"].vertices[0]).toEqual([947.2231,1791.0642]);
  expect(evidence.roads["7940052"].vertices).toContainEqual([1152.5457,1897.4816]);
  expect(evidence.roads["8312849"].vertices.at(-1)).toEqual([1152.5457,1897.4816]);
  expect(Object.values(metrics.seamMeters)).toHaveLength(2);
  for(const gap of Object.values(metrics.seamMeters))expect(gap).toBeLessThan(.041);
  expect(Math.max(...Object.values(metrics.gapsM))).toBeLessThan(.015);
  expect(metrics.southernContactM).toBeGreaterThan(5);
  expect(metrics.houseOverlapM2).toBe(0);
  expect(metrics.previousSurfaceOverlapM2).toBe(0);
 });
 it("keeps all twenty-two original parts of twenty-one independently addressable groups and rejects clipped partial groups",()=>{
  expect(cards).toHaveLength(21);
  expect(new Set(cards.map(k=>k.id)).size).toBe(21);
  expect(metrics.parts).toBe(22);
  expect(Object.keys(evidence.build)).not.toContain("1579941073");
  expect(Object.keys(evidence.build)).not.toContain("1579941013");
  expect(evidence.build["1579903913"].map(p=>p.height).sort()).toEqual([3,6]);
 });
 const triangles=(s:Survey)=>s.model({}).meshes.reduce((n,m)=>n+m.indices.length/3,0);
 it("preserves surveyed shells in all LODs and places every object in exactly one cell",()=>{
  for(const lod of ["near","mid","far"] as const){
   const all=new Survey(lod);
   drawSurfaces(all);expect(drawHouses(all)).toBe(21);
   let count=0,total=0;
   for(const [,cell] of Object.keys(bounds).entries()){
    const s=new Survey(lod);
    drawSurfaces(s,cell);count+=drawHouses(s,cell);total+=triangles(s);
    expect(northeastExpansionCellBounds[cell]).toBeDefined();
   }
   expect(count).toBe(21);
   expect(total).toBe(triangles(all));
   expect(total).toBeGreaterThan(200);
  }
 });
 it("keeps roads when archive shells are hidden and avoids multiplying ownership along seams",()=>{
  function lens(archive:boolean,overview:boolean){
   const s=new Survey("mid","far");drawNortheastExpansion(s,undefined,overview,archive);
   return s.model({}).meshes.flatMap(m=>(m.surfaces??[]).filter(f=>f.part.includes("yablokovaNorthFork")).map(f=>f.part));
  }
  expect(lens(true,false).join(" ")).toContain("1579903913");
  expect(lens(false,false).join(" ")).not.toContain("1579903913");
  expect(lens(false,false).join(" ")).toContain("yablokovaNorthFork.road");
  expect(lens(false,false).join(" ")).toContain("yablokovaNorthFork.axis");
  expect(lens(false,false).join(" ")).toContain("yablokovaNorthFork.walk");
  // The coarse global framing mesh omits this detail-only expansion; real stream cells above retain it.
  expect(lens(true,true)).toEqual([]);
 });
});
