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
 it("keeps all thirty-four original parts of thirty-one independently addressable groups and rejects clipped partial groups",()=>{
  expect(cards).toHaveLength(31);
  expect(new Set(cards.map(k=>k.id)).size).toBe(31);
  expect(metrics.parts).toBe(34);
  expect(Object.keys(evidence.build)).not.toContain("1579941073");
  expect(Object.keys(evidence.build)).not.toContain("1579941013");
  expect(evidence.build["1579903913"].map(p=>p.height).sort()).toEqual([3,6]);
 });
 it("joins the photographed western street to both genuine source intersections",()=>{
  expect(evidence.roads["12096869"].vertices.at(-1)).toEqual([1155.3973,1910.4901]);
  expect(evidence.roads["3916727"].vertices.at(-1)).toEqual([1118.5386,1970.4811]);
  expect(evidence.roads["12375440"].vertices).toEqual([[1193.7686,1968.2821],[1174.4066,2000.0018]]);
  expect(evidence.roads["3916727"].vertices[0]).toEqual([1133.1363,2096.1563]);
  expect(Object.values(metrics.gapsM).every(n=>n<.015)).toBe(true);
  expect(metrics.photoVergeM2).toBeGreaterThan(100);
 });
 it("retains the three photographed source eaves and continuous gables in all LODs",()=>{
  const counts=[];
  for(const lod of ["near","mid","far"] as const){
   const s=new Survey(lod);
   expect(drawHouses(s,undefined,false,false)).toBe(10);
   const model=s.model({});
   const maxima=[0,0,0];
   const ids=["1579912453","1579912953","1579913053"];
   for(const mesh of model.meshes)for(const item of mesh.surfaces??[]){
    for(const [i,id] of ids.entries())if(item.part.includes(id)){
     const hs=Array.from(mesh.indices.subarray(item.firstIndex,item.firstIndex+item.indexCount),index=>mesh.positions[index*3+1]!);
     maxima[i]=Math.max(maxima[i]!,...hs);
    }
   }
   expect(maxima[0]).toBeCloseTo(4.9);
   expect(maxima[1]).toBeCloseTo(5.35);
   expect(maxima[2]).toBeCloseTo(5.2);
   counts.push(model.meshes.reduce((n,m)=>n+m.indices.length/3,0));
  }
  expect(counts[0]!).toBeGreaterThan(counts[1]!);
  expect(counts[1]!).toBeGreaterThan(counts[2]!);
 });
 it("keeps the photographed garage in its original owner cell, with hip and double doors plus a connected apron",()=>{
  expect(metrics.photoApronM2).toBeGreaterThan(15);
  expect(metrics.photoApronRoadContactM).toBeGreaterThan(4);
  expect(metrics.photoApronWallContactM).toBeGreaterThan(4);
  const s=new Survey("near");drawSurfaces(s);drawHouses(s,undefined,false,false);
  const tags=s.model({}).meshes.flatMap(m=>(m.surfaces??[]).map(x=>[x.part,x.partType??""] as const));
  expect(tags.some(([p,t])=>p.includes("3435838885")&&t.endsWith(":observedHipRoof"))).toBe(true);
  expect(tags.filter(([p,t])=>p.includes("3435838885")&&t.endsWith(":observedGarageDoor"))).toHaveLength(2);
  expect(tags.some(([p])=>p.includes("yablokovaNorthFork.apron"))).toBe(true);
  expect(tags.some(([p])=>p.includes("1579912713")&&p.endsWith(".chimney"))).toBe(true);
 });
 it("caps the photograph-supported Prigorodnaya junction and decorates only the identified multipart wall",()=>{
  expect(evidence.roads["12270479"].vertices).toEqual([[1200.0659,2127.3055],[1177.8622,2115.8384],[1133.1363,2096.1563],[1094.0804,2078.0623]]);
  expect(evidence.build["1579891743"].map(p=>p.height).sort()).toEqual([3,6]);
  const s=new Survey("near");drawSurfaces(s);drawHouses(s,undefined,false,false);
  const tags=s.model({}).meshes.flatMap(m=>(m.surfaces??[]).map(x=>[x.part,x.partType??""] as const));
  expect(tags.filter(([p,t])=>p.includes("1579914513")&&t.endsWith(":observedBlueCarvedSurround"))).toHaveLength(4);
  expect(tags.some(([p])=>p.includes("6457134942"))).toBe(false);
  expect(tags.some(([p])=>p.includes("1579914563"))).toBe(true);
  expect(metrics.gapsM["12270479"]).toBe(0);
 });
 it("keeps the photographed east Prigorodnaya fronts distinct and unreviewed outbuilding neutral",()=>{
  expect(evidence.build["1579813053"].map(p=>p.height).sort()).toEqual([3,6]);
  const s=new Survey("near");drawHouses(s,undefined,false,false);
  const tags=s.model({}).meshes.flatMap(m=>(m.surfaces??[]).map(x=>[x.part,x.partType??""] as const));
  expect(tags.filter(([p,t])=>p.includes("1579914113")&&t.endsWith(":observedDiagonalTimberBoard"))).toHaveLength(16);
  expect(tags.filter(([p,t])=>p.includes("1579914113")&&t.endsWith(":observedOpening"))).toHaveLength(4);
  expect(tags.some(([p,t])=>p.includes("1579913083")&&t.endsWith(":observedHipRoof"))).toBe(true);
  expect(tags.some(([p])=>p.includes("6798361564"))).toBe(false);
 });
 it("places the photograph-matched public kit outside road beds and does not invent crossing paint",()=>{
  expect(evidence.publicFrontage.fixtures).toHaveLength(3);
  expect(Object.values(metrics.fixtureClearanceM).every(n=>n>.15)).toBe(true);
  expect(metrics.photoGravelM2).toBeGreaterThan(30);
  expect(metrics.photoGrassM2).toBeGreaterThan(65);
  const a=new Survey("near");drawSurfaces(a);
  const tags=a.model({}).meshes.flatMap(m=>(m.surfaces??[]).map(x=>[x.part,x.partType??""] as const));
  expect(tags.filter(([p,t])=>p.includes("crossing-sign-pole")&&t.endsWith(":observedPedestrianCrossingSign"))).toHaveLength(1);
  expect(tags.some(([p,t])=>p.includes("junction-braced-pole")&&t.endsWith(":photographedConcreteBrace"))).toBe(true);
  expect(tags.some(([p,t])=>p.includes("east-kiosk-pole")&&t.endsWith(":observedRoadsideUtilityCabinet"))).toBe(true);
  expect(tags.some(([p])=>p.includes("public.hedge"))).toBe(true);
  expect(tags.some(([p])=>/zebra|roadPaint/i.test(p))).toBe(false);
  const overview=new Survey("far");drawSurfaces(overview,undefined,true);
  expect(overview.model({}).meshes.flatMap(m=>m.surfaces??[]).some(x=>x.part.includes(".public."))).toBe(false);
 });
 const triangles=(s:Survey)=>s.model({}).meshes.reduce((n,m)=>n+m.indices.length/3,0);
 it("preserves surveyed shells in all LODs and places every object in exactly one cell",()=>{
  for(const lod of ["near","mid","far"] as const){
   const all=new Survey(lod);
   drawSurfaces(all);expect(drawHouses(all)).toBe(31);
   let count=0,total=0;
   for(const [,cell] of Object.keys(bounds).entries()){
    const s=new Survey(lod);
    drawSurfaces(s,cell);count+=drawHouses(s,cell);total+=triangles(s);
    expect(northeastExpansionCellBounds[cell]).toBeDefined();
   }
   expect(count).toBe(31);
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
  expect(lens(false,false).join(" ")).toContain("1579912453");
  expect(lens(false,false).join(" ")).toContain("1579912953");
  expect(lens(false,false).join(" ")).toContain("1579913053");
  expect(lens(false,false).join(" ")).toContain("yablokovaNorthFork.road");
  expect(lens(false,false).join(" ")).toContain("yablokovaNorthFork.axis");
  expect(lens(false,false).join(" ")).toContain("yablokovaNorthFork.walk");
  // The coarse global framing mesh omits this detail-only expansion; real stream cells above retain it.
  expect(lens(true,true)).toEqual([]);
 });
});
