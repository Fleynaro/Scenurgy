import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawVetvistayaPublicLoop,vetvistayaPublicLoopEvidence as v} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/west-kamskaya-vetvistaya-loop";
import {westKamskayaContinuationEvidence as k} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/west-kamskaya-continuation";
import {drawNorthwestPublicBranches,northwestPublicBranchesBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-public-branches";
import {northwestHousing,northwestHousingCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";

const area=(t:number[][])=>Math.abs((t[1]![0]!-t[0]![0]!)*(t[2]![1]!-t[0]![1]!)-(t[1]![1]!-t[0]![1]!)*(t[2]![0]!-t[0]![0]!))/2;
describe("archived public Vetvistaya / Yagodnaya link",()=>{
 it("binds two existing roads through internal and end junctions without extending the source",()=>{
  expect(v.paths.map(p=>[p.row,p.id,p.lengthM])).toEqual([[45,"12000262",249.388],[46,"3642975",133.77]]);
  expect(v.labels.map(q=>q.id)).toEqual(["2932062","3006452"]);
  expect(v.paths[0]!.axis[0]).toEqual(v.paths[1]!.axis[0]);
  expect(v.paths[0]!.axis[0]).toEqual(v.connections.westernT);
  expect(v.paths[0]!.axis.at(-1)).toEqual(v.connections.kamaSouth);
  expect(v.paths[1]!.axis.at(-1)).toEqual(v.connections.kamaNorth);
  expect(k.connections.junctionCandidatesNotDrawn.map(j=>j.anchor)).toEqual(expect.arrayContaining([v.connections.kamaSouth,v.connections.kamaNorth]));
  expect(v.connections.existingPavementOverlapM2).toBeCloseTo(45.912,3);
  expect(v.connections.buildingsTrimM2).toBeCloseTo(6.162,3);
  expect(new Set([...v.observedMouths.south,...v.observedMouths.north]).size).toBe(4);
 });
 it("splits 137 nondegenerate triangles across eight exactly owned cells and renders source surface at every LOD",()=>{
  expect(Object.keys(v.cells)).toHaveLength(8);
  const ts=Object.values(v.cells).flat();
  expect(ts).toHaveLength(137);expect(ts.reduce((s,t)=>s+area(t),0)).toBeCloseTo(v.roadAreaM2,1);
  for(const [cell,tris] of Object.entries(v.cells)){
   const [,I,J]=/^x(-?\d+)-z(-?\d+)$/.exec(cell)!;
   for(const t of tris){expect(area(t)).toBeGreaterThan(0);for(const [x,z] of t){
    expect(x).toBeGreaterThanOrEqual(Number(I)*96);expect(x).toBeLessThanOrEqual((Number(I)+1)*96);
    expect(z).toBeGreaterThanOrEqual(Number(J)*96);expect(z).toBeLessThanOrEqual((Number(J)+1)*96);
   }}
   expect(northwestPublicBranchesBounds[cell]).toBeDefined();
   for(const lod of ["near","mid","far"] as const){
    const s=new Survey(lod),direct=new Survey(lod);
    drawNorthwestPublicBranches(s,cell);
    expect(drawVetvistayaPublicLoop(direct,cell)).toBe(tris.length);
    const shapes=s.model().meshes.flatMap(m=>m.surfaces??[]).filter(q=>q.part.includes("vetvistaya-yagodnaya.public-loop"));
    expect(shapes.map(q=>q.part)).toEqual(["kondratovo.vetvistaya-yagodnaya.public-loop."+cell]);
   }
  }
 });
 it("preserves all 37 original parts of 35 complete groups independently of the adjacent main road",()=>{
  const owners=Object.entries(v.groups);
  expect(owners).toHaveLength(35);
  expect(owners.reduce((n,[,g])=>n+g.source.length,0)).toBe(37);
  for(const [id,g] of owners){
   expect(v.sharedOwnersExcluded).not.toContain(id);
   expect(k.groups).not.toHaveProperty(id);
   expect(northwestHousing[id]).toEqual(g);
   expect(northwestHousingCards.filter(v=>v.id.endsWith(id))).toHaveLength(1);
   const maxHeight=Math.max(...g.source.map(q=>Number(q[3])));
   if(maxHeight>0)expect(Math.max(...g.tops.map(q=>q[0]!))).toBe(maxHeight);
   expect(g.source.every(q=>q[0]==="15/21490/9901")).toBe(true);
  }
 });
});
