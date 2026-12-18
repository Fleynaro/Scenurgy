import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawBulkDistrictOwners} from "../../asset-packs/real-cities/perm/kondratovo/chunks/district-bulk-expansion";
import verge from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-archive/shosseynaya-verge.generated.json";
import roads from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-streets/surfaces.generated.json";
import census from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-archive/survey.json";
import {owner as silver} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-archive/g4123504462";
import {owner as log} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-archive/g2001227067";
import {owner as gate} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-archive/g6457134522";
import {owner as unconfirmed} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-archive/g1580116314";

const lods=["near","mid","far"] as const;
const names=(s:Survey)=>s.model().meshes.flatMap(m=>(m.surfaces??[]).map(p=>p.part));
const max=(s:Survey)=>Math.max(...s.model().meshes.flatMap(m=>Array.from(m.positions).filter((_,i)=>i%3===1)));
const count=(s:Survey,what:string)=>names(s).filter(n=>n.includes(what)).length;
const sizes=(s:Survey)=>s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
const samples=[
 {id:"4123504462",h:3,owner:silver,part:"upperNarrowSlit.glass",shape:"foldedRoof"},
 {id:"2001227067",h:5,owner:log,part:"darkEave",shape:"foldedRoof"},
 {id:"6457134522",h:3,owner:gate,part:"blueGateLeaf",shape:"paleCourse"},
] as const;
describe("Observed Shosseynaya neighboring frontages",()=>{
 it("keeps all source maxima and archive comparison, with independent small LODs",()=>{
  for(const {owner,h,shape,part} of samples){
   const budgets=[];
   for(const lod of lods){
    const a=new Survey(lod),p=new Survey(lod);
    owner.place(a,"archive");owner.place(p,"panorama");
    expect(max(a)).toBe(h);expect(max(p)).toBeCloseTo(h,4);
    expect(count(a,shape)).toBe(0);expect(count(p,shape)).toBeGreaterThan(0);
    expect(count(p,part)).toBeGreaterThan(0);budgets.push(sizes(p));
   }
   expect(budgets[0]!).toBeLessThan(140);
   expect(budgets[0]!).toBeGreaterThan(budgets[1]!);
   expect(budgets[1]!).toBeGreaterThan(budgets[2]!);
  }
 });
 it("shows a verified upper slit and exterior gate but does not add unsupported ground entrances",()=>{
  const a=new Survey("near"),b=new Survey("near"),c=new Survey("near");
  silver.place(a,"panorama");log.place(b,"panorama");gate.place(c,"panorama");
  expect(names(a).filter(k=>k.includes(".glass"))).toEqual([expect.stringContaining(".edge0.3.upperNarrowSlit")]);
  expect(names(b).some(k=>/door|glass|entrance/i.test(k))).toBe(false);
  expect(names(c).find(k=>k.includes(".blueGateLeaf"))).toContain(".edge0.3.");
  const unsure=new Survey("near");unconfirmed.place(unsure,"panorama");
  expect(max(unsure)).toBeCloseTo(.013,4);
 });
 it("adds a narrow grass verge, clear of the archive road and absent from the source comparison",()=>{
  expect(verge.roadSource).toBe("3497149");expect(verge.areaM2).toBeGreaterThan(10);
  expect(verge.areaM2).toBeLessThan(42);
  const a=new Survey("mid"),v=new Survey("mid");silver.place(a,"archive");silver.place(v,"panorama");
  expect(count(v,"3497149.photoVerge")).toBe(1);expect(count(a,"3497149.photoVerge")).toBe(0);
  const det=(a:number[],b:number[],p:number[])=>(b[0]!-a[0]!)*(p[1]!-a[1]!)-(b[1]!-a[1]!)*(p[0]!-a[0]!);
  for(const tri of verge.triangles)for(const p of tri){
   expect(p[0]).toBeGreaterThanOrEqual(384);expect(p[0]).toBeLessThan(480);
   expect(p[1]).toBeGreaterThanOrEqual(1056);expect(p[1]).toBeLessThan(1152);
   for(const c of Object.values(roads.cells))for(const t of Object.values(c).flat()){
    const [a,b,c]=t,d=[det(a!,b!,p),det(b!,c!,p),det(c!,a!,p)];
    if(d.every(x=>x>0)||d.every(x=>x<0))throw Error("Grass on existing pavement");
   }
  }
 });
 it("streams each frontage only through its recorded owner cell",async()=>{
  for(const {id,part} of samples){
   const cell=census.owners[id].ownerCell,s=new Survey("mid"),a=new Survey("mid");
   await drawBulkDistrictOwners(s,cell);await drawBulkDistrictOwners(a,cell,"archive");
   expect(count(s,part)).toBeGreaterThan(0);expect(count(a,part)).toBe(0);
  }
 });
});
