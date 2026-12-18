import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawBulkDistrictOwners} from "../../asset-packs/real-cities/perm/kondratovo/chunks/district-bulk-expansion";
import {owner as coated} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-archive/g6763014464";
import {owner as blue} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-archive/g4123371212";
import {drawSouthwestEdgeServiceCourt as draw,southwestEdgeServiceCourtEvidence as evidence,southwestEdgeServiceCourtBounds as bounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-streets/edge-service-court";
import data from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-streets/edge-service-court.generated.json";
const tris=(s:Survey)=>s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
const names=(s:Survey)=>s.model().meshes.flatMap(m=>(m.surfaces??[]).map(p=>p.part));
const max=(s:Survey)=>Math.max(...s.model().meshes.flatMap(m=>Array.from(m.positions).filter((_,i)=>i%3===1)));
const det=(a:number[],b:number[],p:number[])=>(b[0]!-a[0]!)*(p[1]!-a[1]!)-(b[1]!-a[1]!)*(p[0]!-a[0]!);
const covered=([a,b,c]:number[][],p:number[],eps=0)=>{
 const d=[det(a!,b!,p),det(b!,c!,p),det(c!,a!,p)];return d.every(x=>x>=-eps)||d.every(x=>x<=eps);
};
describe("Observed southwestern edge courtyard",()=>{
 it("preserves both source heights and the archive comparison through actual owner cells",async()=>{
  for(const [owner,cell,component] of [[coated,"x7-z9","upperCoatedSash"],[blue,"x8-z9","upstairsBlueWindow"]] as const){
   const budgets=[];
   for(const lod of ["near","mid","far"] as const){
    const a=new Survey(lod),p=new Survey(lod);owner.place(a,"archive");owner.place(p,"panorama");
    expect(max(a)).toBe(6);expect(max(p)).toBeCloseTo(6,4);
    expect(names(a).some(n=>n.includes(component))).toBe(false);expect(names(p).some(n=>n.includes(component))).toBe(true);
    expect(names(p).every(n=>!/door|entrance/i.test(n))).toBe(true);budgets.push(tris(p));
   }
   expect(budgets[0]!).toBeGreaterThan(budgets[1]!);expect(budgets[1]!).toBeGreaterThan(budgets[2]!);
   const live=new Survey("mid");await drawBulkDistrictOwners(live,cell);expect(names(live).some(n=>n.includes(component))).toBe(true);
  }
 });
 it("covers the original three lines, closes their two junctions, and excludes the adjacent sector",()=>{
  expect(Object.keys(bounds)).toEqual(["x7-z9","x8-z9"]);
  expect(evidence.sourceJunctionOffsetM).toBeCloseTo(.149,3);
  expect(evidence.lawn.id).toBe("1667459");
  const roads=Object.values(data.cells).flatMap(c=>[...c["19165314"],...c["2745674"],...c["4699183"]]);
  for(const id of ["19165314","2745674","4699183"] as const){
   const road=evidence[id];
   for(let j=1;j<road.axis.length;j++){
    const a=road.axis[j-1]!,b=road.axis[j]!;
    for(let i=0;i<=24;i++){
     const t=i/24,p=[a[0]!+(b[0]!-a[0]!)*t,a[1]!+(b[1]!-a[1]!)*t];
     expect(p[0]).toBeLessThan(795);
     expect(roads.some(tri=>covered(tri,p,.011))).toBe(true);
    }
   }
  }
  expect(draw(new Survey("near"),"x6-z9")).toBe(0);
  const a=new Survey("near"),b=new Survey("near");expect(draw(a,"x7-z9")).toBeGreaterThan(0);expect(draw(b,"x8-z9")).toBeGreaterThan(0);
  expect(names(a).some(x=>x.includes(".lawn."))).toBe(true);
 });
});
