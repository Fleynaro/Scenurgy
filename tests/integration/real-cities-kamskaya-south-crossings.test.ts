import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawKamskayaSouthCrossings,kamskayaSouthCrossingEvidence as v} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/kamskaya-south-crossings";
import {withoutKamskayaSouthDetailAxis} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/kamskaya-south-crossings/archive-axes";
import {drawNorthwestPublicBranches,northwestPublicBranchesBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-public-branches";
import {archiveDistrict} from "../../asset-packs/real-cities/perm/kondratovo/area/draw";
import {areaTiles} from "../../asset-packs/real-cities/perm/kondratovo/area/catalog.generated";

type P=readonly number[];
const cross=(a:P,b:P,c:P)=>(b[0]!-a[0]!)*(c[1]!-a[1]!)-(b[1]!-a[1]!)*(c[0]!-a[0]!);
const triangles=Object.values(v.cells).flat();
const fits=(p:P,[a,b,c]:P[])=>{
 if(!a||!b||!c)return false;
 const s=[cross(a,b,p),cross(b,c,p),cross(c,a,p)];
 return s.every(x=>x<=.001)||s.every(x=>x>=-.001);
};
const allPatch=triangles.filter(q=>q.kind==="weld").flatMap(q=>q.triangles);
const surfaces=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces??[]);

describe("two southern Kamskaya photo crossings and their existing-network handoff",()=>{
 it("ties the two different stripe sequences to the original axis, not the nearby checker markings",()=>{
  expect(v.crossings.map(q=>[q.row,q.id,q.roadId,q.paintBands])).toEqual([[269,"740563","13565979",13],[255,"740830","3495268",7]]);
  for(const p of v.crossings){
   expect(new Set(p.publicImages).size).toBe(3);
   const shapes=triangles.filter(t=>t.id.startsWith(p.id+"."));
   expect(new Set(shapes.map(t=>t.id)).size).toBe(p.paintBands);
   expect(new Set(shapes.filter(t=>t.kind==="yellow").map(t=>t.id)).size).toBe(p.id==="740563"?6:0);
   expect(shapes.flatMap(f=>f.triangles).reduce((a,t)=>a+Math.abs(cross(t[0]!,t[1]!,t[2]!))/2,0)).toBeCloseTo(p.paintAreaM2,2);
  }
  expect(v.crossings.map(q=>q.excludedSidewalkM2)).toEqual([0,.203]);
  expect(v.crossings.map(q=>q.estimatedPaintSpanM)).toEqual([6.62,5.30]);
  expect(v.signs).toHaveLength(4);
 });
 it("closes just the exact missing source excursion at the same physical datum",()=>{
  expect(v.weld.oldEnds).toEqual([[201.73,244.05],[190.4,244.05]]);
  expect(v.weld.axisLengthM).toBeCloseTo(11.431,3);
  expect(v.weld.widthM).toBe(6.5);
  expect(v.weld.oldOverlapM2).toBe(0);
  expect(allPatch.reduce((a,t)=>a+Math.abs(cross(t[0]!,t[1]!,t[2]!))/2,0)).toBeCloseTo(v.weld.addedM2,2);
  for(const [i,p] of v.weld.source.entries()){
   if(i===0||i===v.weld.source.length-1)continue;
   expect(allPatch.some(t=>fits(p,t))).toBe(true);
  }
  // Existing surface either side of the repair is not emitted again.
  for(const x of [187,206])expect(allPatch.some(t=>fits([x,244],t))).toBe(false);
  const a=new Survey("far");drawKamskayaSouthCrossings(a,undefined,true);
  expect(surfaces(a).map(p=>p.part).sort()).toEqual(["kondratovo.southern-kamskaya.crossing.3495268.weld.x1-z2","kondratovo.southern-kamskaya.crossing.3495268.weld.x2-z2"]);
  expect(a.model().meshes.flatMap(m=>Array.from(m.positions).filter((_,i)=>i%3===1)).every(y=>Math.abs(y-.025)<.00001)).toBe(true);
 });
 it("draws the correct world cells in all LODs and leaves the archive axis intact in archive mode",()=>{
  expect(Object.keys(v.bounds).sort()).toEqual(["x1-z2","x1-z4","x2-z2"]);
  for(const lod of ["near","mid","far"] as const)for(const id of Object.keys(v.bounds)){
   const d=new Survey(lod),direct=new Survey(lod);
   drawNorthwestPublicBranches(d,id);drawKamskayaSouthCrossings(direct,id);
   expect(northwestPublicBranchesBounds[id]).toBeDefined();
   expect(surfaces(d).filter(p=>p.part.includes("southern-kamskaya.crossing.")).map(p=>p.part)).toEqual(surfaces(direct).map(p=>p.part));
  }
  const sparse=areaTiles.filter(t=>t.key==="15/21490/9902");
  const original=archiveDistrict(sparse,new Set(),false,undefined,false);
  const detail=archiveDistrict(withoutKamskayaSouthDetailAxis(sparse),new Set(),false,undefined,false);
  const ids=(m:typeof original)=>m.meshes.flatMap(q=>q.surfaces??[]).map(q=>q.part);
  expect(ids(original).filter(p=>p.includes(".f740830.crossing."))).toHaveLength(1);
  expect(ids(detail).filter(p=>p.includes(".f740830.crossing."))).toHaveLength(0);
  expect(ids(original).filter(p=>!p.includes(".f740830.crossing."))).toEqual(ids(detail));
  expect(sparse[0]!.streets.some(p=>p.id==="740830")).toBe(true);
 });
});
