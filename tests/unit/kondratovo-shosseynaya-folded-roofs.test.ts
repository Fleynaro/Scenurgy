import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {northwestHousing} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
import {drawShosseynayaSpruce,shosseynayaSpruceEvidence,drawShosseynayaGambrel,paintShosseynayaCreamGable,paintShosseynayaFoldedFace,shosseynayaFoldedEvidence as reference} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/shosseynaya-folded-roofs";

function area([a,b,c,d,e,f]:readonly number[]){
 return Math.abs((c!-a!)*(f!-b!)-(d!-b!)*(e!-a!))/2;
}
function roofAreaAndCap(s:Survey){
 let metricArea=0,maxY=0;
 for(const m of s.model().meshes)for(const r of m.surfaces??[]){
  if(!r.part.endsWith(".roof"))continue;
  for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i+=3){
   const q=[0,1,2].map(j=>m.indices[i+j]!*3);
   metricArea+=area(q.flatMap(k=>[m.positions[k]!,m.positions[k+2]!]));
   maxY=Math.max(maxY,...q.map(k=>m.positions[k+1]!));
  }
 }
 return [metricArea,maxY];
}
describe("Four visible low rises on Shosseynaya",()=>{
 it("restores both roof types without changing either outline",()=>{
  for(const [info,draw] of [[reference.gambrel,drawShosseynayaGambrel],[reference.cream,paintShosseynayaCreamGable]] as const) {
   const shape=northwestHousing[info.id]!;
   const tris=shape.plans.length?shape.plans:shape.tops.map(t=>t.slice(1));
   for(const lod of ["near","mid","far"] as const){
    const s=new Survey(lod);
    expect(draw(s,info.id,[700,1300])).toBe(true);
    const [sum,h]=roofAreaAndCap(s);
    expect(sum).toBeCloseTo(tris.reduce((n,t)=>n+area(t),0),3);
    expect(h).toBeCloseTo(info.ridge,4);
   }
  }
 });
 it("restricts material replacements to the correct original owner and side",()=>{
  for(const [info,i] of [[reference.cream,3],[reference.timber,5],[reference.render,7]] as const) {
   const row=northwestHousing[info.id]!.walls[i]! as [number,number,number,number,number,number],s=new Survey("near");
   expect(paintShosseynayaFoldedFace(s,info.id,i,row,[0,0])).toBe(true);
   expect(paintShosseynayaFoldedFace(s,info.id,999,row,[0,0])).toBe(false);
   expect(s.model().meshes.length).toBeGreaterThan(1);
  }
  expect(new Set(Object.values(reference).map(p=>p.id)).size).toBe(4);
  expect(Object.values(reference).every(p=>new Set(p.refs).size===2)).toBe(true);
 });
});

it("places the twice-observed spruce in only its bounded street cell",()=>{
 const a=shosseynayaSpruceEvidence, wrong=new Survey("near"),s=new Survey("near");
 expect(a.maxRadius).toBeLessThan(Math.min(a.roadClearance,a.buildingClearance));
 expect(drawShosseynayaSpruce(wrong,"x6-z13")).toBe(false);
 expect(wrong.model().meshes).toHaveLength(0);
 expect(drawShosseynayaSpruce(s,"x7-z13")).toBe(true);
 expect(s.model().meshes.length).toBeGreaterThan(2);
});