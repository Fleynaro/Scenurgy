import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {house as a} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/rough-ne/1580394794";
import {house as b} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/rough-ne/1580394984";
import {house as c} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/rough-ne/1580384364";
import {house as d} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/rough-ne/1984739701";
const quartet=[a,b,c,d];
function faceGroups(s:Survey){
 return new Set(s.model().meshes.flatMap(m=>(m.surfaces??[]).map(r=>r.part)));
}
function roofMeasures(s:Survey){
 let area=0,top=-Infinity;
 for(const m of s.model().meshes)for(const r of m.surfaces??[])if(r.part.endsWith(".roof")){
  const ps=m.positions,ix=m.indices;
  for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i+=3){
   const ia=ix[i]!*3,ib=ix[i+1]!*3,ic=ix[i+2]!*3;
   top=Math.max(top,ps[ia+1]!,ps[ib+1]!,ps[ic+1]!);
   area+=.5*Math.abs((ps[ib]!-ps[ia]!)*(ps[ic+2]!-ps[ia+2]!)-(ps[ib+2]!-ps[ia+2]!)*(ps[ic]!-ps[ia]!));
  }
 }
 return {area,top};
}
describe("large, individually observed NE Kondratovo exterior forms",()=>{
 it("leaves all broad colour or relief overrides out of the archive view",()=>{
  for(const [house,part] of [[a,"northMasonryBelt"],[b,"eastBayPier"],[c,"highWindowRebate"],[d,"westContinuousYellowBand"]] as const){
   const au=new Survey("near"),ph=new Survey("near");house.place(au,"archive");house.place(ph,"panorama");
   expect(house.spec.stations?.length).toBeGreaterThanOrEqual(2);
   expect([...faceGroups(au)].some(x=>x.endsWith(part))).toBe(false);
   expect([...faceGroups(ph)].some(x=>x.endsWith(part))).toBe(true);
   expect([...faceGroups(ph)].some(x=>x.includes("mappedResidentialEntry"))).toBe(false);
  }
 });
 it("joins the high roof shapes without changing any source footprint or drawing a second layer over the triangles",()=>{
  for(const h of quartet){
   const au=new Survey("near");h.place(au,"archive");
   const original=roofMeasures(au);
   for(const lod of ["near","mid","far"] as const){
    const ph=new Survey(lod);h.place(ph,"panorama");
    const result=roofMeasures(ph);
    expect(result.area).toBeCloseTo(original.area,2);
    expect(result.top).toBeGreaterThanOrEqual(original.top);
    if(h===b)expect(result.top).toBeGreaterThan(9.25);
   }
  }
 });
 it("records the multiterrace house and the two-storey street wing as single owners, not duplicated parts",()=>{
  expect(new Set(quartet.map(h=>h.source.id)).size).toBe(4);
  expect(c.source.parts).toHaveLength(5);
  expect(d.source.parts).toHaveLength(1);
  expect(d.source.parts[0]?.h).toBe(6);
 });
});
