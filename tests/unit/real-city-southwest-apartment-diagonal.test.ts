import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawBulkDistrictOwners} from "../../asset-packs/real-cities/perm/kondratovo/chunks/district-bulk-expansion";
import {owner as tower} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-archive/g5733078437";
import {drawSouthwestApartmentDiagonal as draw,southwestApartmentDiagonalBounds as bounds,southwestApartmentDiagonalEvidence as evidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-streets/apartment-diagonal";
import data from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-streets/apartment-diagonal.generated.json";
import roads from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-streets/surfaces.generated.json";

const lods=["near","mid","far"] as const;
const names=(s:Survey)=>s.model().meshes.flatMap(m=>(m.surfaces??[]).map(p=>p.part));
const max=(s:Survey)=>Math.max(...s.model().meshes.flatMap(m=>Array.from(m.positions).filter((_,i)=>i%3===1)));
const count=(s:Survey,what:string)=>names(s).filter(n=>n.includes(what)).length;
const sizes=(s:Survey)=>s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
const dot=(a:number[],b:number[],p:number[])=>(b[0]!-a[0]!)*(p[1]!-a[1]!)-(b[1]!-a[1]!)*(p[0]!-a[0]!);
const contains=([a,b,c]:number[][],p:number[],eps=0)=>{
 const d=[dot(a!,b!,p),dot(b!,c!,p),dot(c!,a!,p)];
 return d.every(x=>x>=-eps)||d.every(x=>x<=eps);
};
describe("Open southwest apartment court and source diagonal",()=>{
 it("keeps the fixed tower archive, heights and separate LOD budgets",async()=>{
  const counts=[];
  for(const l of lods){
   const b=new Survey(l),a=new Survey(l);tower.place(b,"panorama");tower.place(a,"archive");
   expect(max(b)).toBeCloseTo(48,4);expect(max(a)).toBe(48);
   expect(count(b,"rowOfWestGlazing")).toBeGreaterThan(14);expect(count(a,"rowOfWestGlazing")).toBe(0);
   expect(count(b,"entrance")+count(b,"Entrance")).toBe(0);
   counts.push(sizes(b));
  }
  expect(counts[0]!).toBeGreaterThan(counts[1]!);expect(counts[1]!).toBeGreaterThan(counts[2]!);
  expect(counts[0]!).toBeLessThan(1600);
  const a=new Survey("mid");await drawBulkDistrictOwners(a,"x7-z10");expect(count(a,"rowOfWestGlazing")).toBeGreaterThan(14);
 });
 it("joins the source diagonal to existing pavement at both ends without equal-height overlap",()=>{
  const orig=roads.cells["x6-z10"].road,add=data.cells["x6-z10"].drive;
  expect(evidence.axis.id).toBe("2298978");expect(evidence.axis.joins).toBe("2298974");
  expect(evidence.axis.lengthM).toBeCloseTo(40.085,3);
  const [a,b]=evidence.axis.points;
  expect(orig.some(t=>contains(t,a!))).toBe(true);
  expect(orig.some(t=>contains(t,b!))).toBe(true);
  for(let i=0;i<=80;i++){
   const k=i/80,p=[a![0]!*(1-k)+b![0]!*k,a![1]!*(1-k)+b![1]!*k];
   expect([...orig,...add].some(t=>contains(t,p,.008))).toBe(true);
  }
  for(const t of add){
   const p=[t.reduce((a,p)=>a+p[0]!,0)/3,t.reduce((a,p)=>a+p[1]!,0)/3];
   expect(orig.some(s=>contains(s,p))).toBe(false);
  }
 });
 it("ships a single ground cell, source lawn and only its photographed curb arc",()=>{
  expect(Object.keys(bounds)).toEqual(["x6-z10"]);expect(evidence.lawn.id).toBe("2261426");
  expect(evidence.lawnM2).toBeGreaterThan(105);expect(evidence.curbM).toBeGreaterThan(20);
  expect(draw(new Survey("near"),"x7-z10")).toBe(0);
  const d=new Survey("near");expect(draw(d,"x6-z10")).toBeGreaterThanOrEqual(20);
  expect(count(d,"sourceLawn2261426")).toBe(1);expect(count(d,"sourceDiagonal2298978")).toBe(1);
  expect(count(d,"visibleLawnCurb")).toBeGreaterThan(5);
 });
});
