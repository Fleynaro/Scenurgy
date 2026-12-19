import {garazhnayaKamskayaEvidence as garazhnaya} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/garazhnaya-kamskaya-link";
import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawKamskayaEasternThrough,kamskayaEasternThroughEvidence as ext,drawKamskayaEasternPublicMouth,kamskayaEasternPublicMouthEvidence as ev} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/west-kamskaya-eastern-public-mouth";
import {drawNorthwestPublicBranches,northwestPublicBranchesBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-public-branches";
import {northwestHousing,northwestHousingCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
import {westKamskayaContinuationEvidence as kama} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/west-kamskaya-continuation";

const area=(t:number[][])=>Math.abs((t[1]![0]!-t[0]![0]!)*(t[2]![1]!-t[0]![1]!)-(t[1]![1]!-t[0]![1]!)*(t[2]![0]!-t[0]![0]!))/2;
describe("photograph-confirmed east entrance from Kamskaya",()=>{
 it("keeps the photographed mouth distinct from the separate cartographic extension",()=>{
  expect(ev.paths.map(v=>[v.tile,v.row,v.id,v.lengthM])).toEqual([["15/21490/9901",48,"3642942",80.664]]);
  expect(ev.paths[0]!.axis).toEqual([[-28.588,825.58],[-1.931,841.765],[7.907,848.746],[37.777,871.278]]);
  expect(ev.observations).toEqual({mouthRefs:[1759222562,1759222565],farJoinStatus:"uncertain-not-built"});
  expect(ev.connections.kamskayaAxisCrossing).toEqual(kama.connections.junctionCandidatesNotDrawn.find(j=>j.row===48)?.anchor);
  expect(ev.connections.existingPavementOverlapM2).toBeCloseTo(15.899,3);
  expect(ev.connections.buildingsTrimM2).toBe(0);
 });
 it("places ten nonoverlapping ground triangles in three exact active cells",()=>{
  expect(Object.keys(ev.cells)).toEqual(["x-1-z8","x0-z8","x0-z9"]);
  const ts=Object.values(ev.cells).flat();
  expect(ts).toHaveLength(10);
  expect(ts.every(t=>area(t)>0)).toBe(true);
  expect(ts.reduce((s,t)=>s+area(t),0)).toBeCloseTo(ev.roadAreaM2,1);
  for(const lod of ["near","mid","far"] as const)for(const [cell,tris] of Object.entries(ev.cells)){
   const s=new Survey(lod),direct=new Survey(lod);
   expect(northwestPublicBranchesBounds[cell]).toBeDefined();
   expect(drawKamskayaEasternPublicMouth(direct,cell)).toBe(tris.length);
   drawNorthwestPublicBranches(s,cell);
   expect(s.model().meshes.flatMap(m=>m.surfaces??[]).filter(q=>q.part.includes("eastern-public-mouth")).map(q=>q.part)).toEqual(["kondratovo.kamskaya.eastern-public-mouth."+cell]);
  }
 });
 it("uses the four verified source owner geometries once each and no guessed facade",()=>{
  expect(Object.keys(ev.groups)).toEqual(["2101836931","2101837131","2101837441","6457487162"]);
  for(const [id,g] of Object.entries(ev.groups)){
   expect(g.source).toHaveLength(1);
   expect(ev.sharedOwnersExcluded).not.toContain(id);
   expect(g.plans).toHaveLength(0);
   expect(northwestHousing[id]).toEqual(g);
   expect(northwestHousingCards.filter(v=>v.id.endsWith(id))).toHaveLength(1);
  }
  expect(ev.sharedOwnersExcluded).toEqual(expect.arrayContaining(["1580153924"]));
 });
});

describe("the exact eastern continuation toward Garazhnaya",()=>{
 it("takes the two original source runs and contacts the existing road through the original 40 mm seam",()=>{
  expect(ext.paths.map(v=>[v.tile,v.row,v.id,v.lengthM])).toEqual([["15/21490/9901",48,"3642942",492.335],["15/21490/9900",30,"3642942",89.855]]);
  expect(ext.connections.existingMouth).toEqual(ev.paths[0]!.axis.at(-1));
  expect(ext.connections.sourceSeamGapM).toBeCloseTo(.039664,6);
  expect(ext.connections.garazhnayaOffsetM).toBeCloseTo(.182538,6);
  const ts=[...Object.values(ev.cells).flat(),...Object.values(ext.cells).flat(),...Object.values(garazhnaya.cells).flat()];
  const covered=(p:number[])=>ts.some(t=>{
   const signs=t.map((a,i)=>{const b=t[(i+1)%3]!,x=b[0]!-a[0]!,z=b[1]!-a[1]!;
    return (x*(p[1]!-a[1]!)-z*(p[0]!-a[0]!))/Math.hypot(x,z);
   });
   return signs.every(v=>v>=-.008)||signs.every(v=>v<=.008);
  });
  const between=(a:number[],b:number[],t:number)=>a.map((v,i)=>v+(b[i]!-v)*t);
  const [a,b]=ext.connections.sourceSeamEnds;
  for(const p of [a!,b!,between(a!,b!,.5),ext.connections.garazhnayaAxisContact,ext.connections.garazhnayaSourceEnd])expect(covered(p)).toBe(true);
  for(const path of ext.paths)for(let i=1;i<path.axis.length;i++)for(const f of [.05,.25,.5,.75,.95])expect(covered(between(path.axis[i-1]!,path.axis[i]!,f))).toBe(true);
 });
 it("streams each approved source building and new patch once, including the overview representation",()=>{
  expect(Object.keys(ext.groups)).toHaveLength(32);
  for(const [id,g] of Object.entries(ext.groups)){
   expect(g.source.some(v=>v[0]==="15/21490/9901"||v[0]==="15/21490/9900")).toBe(true);
   expect(northwestHousing[id]).toEqual(g);
   expect(northwestHousingCards.filter(v=>v.id.endsWith(id))).toHaveLength(1);
  }
  expect(Object.keys(ext.cells)).toHaveLength(9);
  const expected=Object.values(ext.cells).flat().length;
  const count=(d:Survey)=>d.model().meshes.flatMap(m=>m.surfaces??[]).filter(r=>r.part.includes("eastern-through.")).reduce((n,r)=>n+r.indexCount/3,0);
  for(const lod of ["near","mid","far"] as const){
   let n=0;
   for(const [cell,parts] of Object.entries(ext.cells)){
    expect(northwestPublicBranchesBounds[cell]).toBeDefined();
    const d=new Survey(lod),direct=new Survey(lod);drawNorthwestPublicBranches(d,cell);
    expect(drawKamskayaEasternThrough(direct,cell)).toEqual(parts.length);
    n+=count(d);
   }
   expect(n).toEqual(expected);
  }
  const overview=new Survey("far");drawNorthwestPublicBranches(overview,undefined,true);expect(count(overview)).toEqual(expected);
  const old=overview.model().meshes.flatMap(m=>m.surfaces??[]).filter(r=>r.part.startsWith("kondratovo.garazhnaya.kamskaya."));
  expect(old.reduce((n,r)=>n+r.indexCount/3,0)).toEqual(Object.values(garazhnaya.cells).flat().length);
 });
});
