import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawBulkDistrictOwners} from "../../asset-packs/real-cities/perm/kondratovo/chunks/district-bulk-expansion";
import census from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-archive/survey.json";
import {owner as tower} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-archive/g5197384206";
import {owner as blue} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-archive/g1580368274";
import {vodoprovodnayaStripedSiteEvidence as site} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-archive/vodoprovodnaya-stripe-site";
import data from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-archive/vodoprovodnaya-stripe-site.generated.json";
import roads from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-streets/surfaces.generated.json";

const lods=["near","mid","far"] as const;
const names=(s:Survey)=>s.model().meshes.flatMap(m=>(m.surfaces??[]).map(p=>p.part));
const max=(s:Survey)=>Math.max(...s.model().meshes.flatMap(m=>Array.from(m.positions).filter((_,i)=>i%3===1)));
const count=(s:Survey,what:string)=>names(s).filter(n=>n.includes(what)).length;
const sizes=(s:Survey)=>s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
describe("Vodoprovodnaya open southwest public fronts",()=>{
 it("keeps the existing 48 and 3 m extrema, with only verified arch surfaces",()=>{
  for(const [owner,h,view] of [[tower,48,"continuousWhiteWallBand"],[blue,3,"foldedRoof"]] as const){
   const budgets=[];
   for(const lod of lods){
    const a=new Survey(lod),p=new Survey(lod);
    owner.place(a,"archive");owner.place(p,"panorama");
    expect(max(a)).toBe(h);expect(max(p)).toBeCloseTo(h,4);
    expect(count(a,view)).toBe(0);expect(count(p,view)).toBeGreaterThan(0);
    expect(count(p,"visibleSouthDoorLight")).toBe(h===48?1:0);
    expect(count(p,"mappedEntrance")).toBe(0);
    budgets.push(sizes(p));
   }
   expect(budgets[0]!).toBeGreaterThan(budgets[1]!);
   expect(budgets[1]!).toBeGreaterThan(budgets[2]!);
   expect(budgets[0]!).toBeLessThan(h===48?3000:164);
  }
 });
 it("places its one source lawn and local apron clear of existing public roads",()=>{
  expect(site.tile).toBe("15/21491/9901");expect(site.id).toBe("2515226");expect(site.row).toBe(15);
  expect(site.lawnM2).toBeGreaterThan(20);expect(site.pavedApronApproxM2).toBeGreaterThan(15);
  const a=new Survey("mid"),v=new Survey("mid");tower.place(a,"archive");tower.place(v,"panorama");
  expect(count(v,"5197384206.observedNorthLawn")).toBe(1);expect(count(a,"5197384206.observedNorthLawn")).toBe(0);
  const det=(a:number[],b:number[],p:number[])=>(b[0]!-a[0]!)*(p[1]!-a[1]!)-(b[1]!-a[1]!)*(p[0]!-a[0]!);
  for(const tri of Object.values(data.cells["x6-z10"]).flat())for(const p of tri){
   expect(p[0]).toBeGreaterThanOrEqual(576);expect(p[0]).toBeLessThan(672);
   expect(p[1]).toBeGreaterThanOrEqual(960);expect(p[1]).toBeLessThan(1056);
   for(const t of Object.values(roads.cells).flatMap(c=>Object.values(c).flat())){
    const [a,b,c]=t,d=[det(a!,b!,p),det(b!,c!,p),det(c!,a!,p)];
    if(d.every(x=>x>0)||d.every(x=>x<0))throw Error("Paving or grass on existing southwest pavements");
   }
  }
 });
 it("uses the current owner cells and leaves archive mode unchanged",async()=>{
  for(const [id,part] of [["5197384206","observedNorthLawn"],["1580368274","westernBlueEave"]] as const){
   const cell=census.owners[id].ownerCell,s=new Survey("mid"),a=new Survey("mid");
   await drawBulkDistrictOwners(s,cell);await drawBulkDistrictOwners(a,cell,"archive");
   expect(count(s,part)).toBeGreaterThan(0);expect(count(a,part)).toBe(0);
  }
 });
});
