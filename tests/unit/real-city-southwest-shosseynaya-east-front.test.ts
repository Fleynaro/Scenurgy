import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawBulkDistrictOwners} from "../../asset-packs/real-cities/perm/kondratovo/chunks/district-bulk-expansion";
import {owner as lean} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-archive/g6457134602";
import {owner as wood} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-archive/g6799076744";
import {drawSouthwestShosseynayaEastFront as draw,southwestShosseynayaEastFrontEvidence as evidence,southwestShosseynayaEastFrontBounds as bounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-streets/shosseynaya-east-front";
import data from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-streets/shosseynaya-east-front.generated.json";
import roads from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-streets/surfaces.generated.json";
const names=(s:Survey)=>s.model().meshes.flatMap(m=>(m.surfaces??[]).map(p=>p.part));
const max=(s:Survey)=>Math.max(...s.model().meshes.flatMap(m=>Array.from(m.positions).filter((_,i)=>i%3===1)));
const sizes=(s:Survey)=>s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
const dot=(a:number[],b:number[],p:number[])=>(b[0]!-a[0]!)*(p[1]!-a[1]!)-(b[1]!-a[1]!)*(p[0]!-a[0]!);
const covered=([a,b,c]:number[][],p:number[])=>{
 const d=[dot(a!,b!,p),dot(b!,c!,p),dot(c!,a!,p)];return d.every(x=>x>=0)||d.every(x=>x<=0);
};
describe("Observed Shosseynaya east outbuildings and shoulder",()=>{
 it("preserves source roof maxima and emits reduced photo shapes in x4-z11, not archive mode",async()=>{
  for(const [owner,h,feature] of [[lean,3,"lowVerticalFlashing"],[wood,6,"blueRakeShadow"]] as const){
   const budgets=[];
   for(const lod of ["near","mid","far"] as const){
    const p=new Survey(lod),a=new Survey(lod);owner.place(p,"panorama");owner.place(a,"archive");
    expect(max(p)).toBeCloseTo(h,4);expect(max(a)).toBe(h);
    expect(names(p).some(n=>n.includes(feature))).toBe(true);expect(names(a).some(n=>n.includes(feature))).toBe(false);
    expect(names(p).some(n=>/door|entrance/i.test(n))).toBe(false);
    budgets.push(sizes(p));
   }
   expect(budgets[0]!).toBeGreaterThan(budgets[1]!);expect(budgets[1]!).toBeGreaterThan(budgets[2]!);
   const p=new Survey("mid");await drawBulkDistrictOwners(p,"x4-z11");expect(names(p).some(v=>v.includes(feature))).toBe(true);
  }
 });
 it("keeps the existing street, designated cell and the photograph's shoulder break",()=>{
  expect(Object.keys(bounds)).toEqual(["x4-z11"]);expect(evidence.road).toBe("3497149");
  expect(evidence.gravelM2).toBeGreaterThan(10);expect(evidence.grassM2).toBeGreaterThan(12);
  const a=new Survey("near");expect(draw(new Survey("near"),"x4-z10")).toBe(0);
  expect(draw(a,"x4-z11")).toBeGreaterThan(10);
  expect(names(a).some(p=>p.includes(".eastFront.shoulder"))).toBe(true);
  const all=roads.cells["x4-z11"].road,c=data.cells["x4-z11"];
  for(const t of [...c.grass,...c.shoulder]){
   const p=[t.reduce((a,p)=>a+p[0]!,0)/3,t.reduce((a,p)=>a+p[1]!,0)/3];
   expect(all.some(s=>covered(s,p))).toBe(false);
  }
  expect(names(a).every(s=>!s.includes("parking"))).toBe(true);
 });
});
