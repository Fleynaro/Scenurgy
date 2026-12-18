import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawBulkDistrictOwners} from "../../asset-packs/real-cities/perm/kondratovo/chunks/district-bulk-expansion";
import {owner as zinc} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-archive/g4346195076";
import {owner as roof} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-archive/g2001226617";
import {owner as brick} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-archive/g1580368184";
import {steepRoofFrontFence as fence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-archive/roof-2001226617-frontage";
import surfaces from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-streets/surfaces.generated.json";
const lods=["near","mid","far"] as const;
const tris=(s:Survey)=>s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
const names=(s:Survey)=>s.model().meshes.flatMap(m=>(m.surfaces??[]).map(p=>p.part));
const max=(s:Survey)=>Math.max(...s.model().meshes.flatMap(m=>Array.from(m.positions).filter((_,i)=>i%3===1)));
const count=(s:Survey,what:string)=>names(s).filter(n=>n.includes(what)).length;
describe("Adjacent observed southwest frontage batch",()=>{
 it("keeps all source heights, unmodified archive comparison and shrinking LOD triangle budgets",()=>{
  for(const [owner,h] of [[zinc,3],[roof,5],[brick,3]] as const){
   const budgets=[];
   for(const lod of lods){
    const base=new Survey(lod),detail=new Survey(lod);
    owner.place(detail,"panorama");owner.place(base,"archive");
    expect(max(detail)).toBeCloseTo(h,4);expect(max(base)).toBe(h);
    expect(names(base).every(x=>x.startsWith("archiveSouthwestMid."))).toBe(true);
    expect(tris(detail)).toBeGreaterThan(tris(base));budgets.push(tris(detail));
   }
   expect(budgets[0]!).toBeGreaterThan(budgets[1]!);
   expect(budgets[1]!).toBeGreaterThan(budgets[2]!);
   expect(budgets[0]!).toBeLessThan(450);
  }
 });
 it("only details the witnessed doorway and keeps the selected archive identities",()=>{
  const z=new Survey("near"),r=new Survey("near"),b=new Survey("near");
  expect(zinc.place(z,"panorama").sourceGroup).toBe("4346195076");
  expect(roof.place(r,"panorama").sourceGroup).toBe("2001226617");
  expect(brick.place(b,"panorama").sourceGroup).toBe("1580368184");
  expect(count(z,".fold")).toBeGreaterThan(20); // only two walls of corrugation
  expect(count(z,"Entrance")+count(z,"Leaf")+count(r,"Entrance")+count(r,"Leaf")).toBe(0);
  expect(count(r,".foldedRoof")).toBe(1);
  expect(count(r,"observedBrickStack")).toBe(1);
  expect(count(b,"identifiedSteelLeaf")).toBe(1);
  expect(names(b).find(n=>n.includes("identifiedSteelLeaf"))).toContain(".edge0.1.");
 });
 it("streams each refinement on the pre-existing owner cell only",async()=>{
  for(const [cell,name] of [["x5-z11","thinSheetEave"],["x3-z10","observedBrickStack"],["x7-z8","identifiedSteelLeaf"]] as const){
   const s=new Survey("mid");await drawBulkDistrictOwners(s,cell);
   expect(count(s,name)).toBe(name==="thinSheetEave"?2:1);
   const archive=new Survey("mid");await drawBulkDistrictOwners(archive,cell,"archive");
   expect(count(archive,name)).toBe(0);
  }
 });
 it("keeps the existing street and a clear fence margin independent of LOD",()=>{
  const all=Object.values(surfaces.cells).flatMap(c=>Object.values(c).flat());
  const dot=(a:readonly number[],b:readonly number[],ss:readonly number[])=>{
   const dx=b[0]!-a[0]!,dz=b[1]!-a[1]!,t=Math.min(1,Math.max(0,((ss[0]!-a[0]!)*dx+(ss[1]!-a[1]!)*dz)/(dx*dx+dz*dz||1)));
   return Math.hypot(a[0]!+t*dx-ss[0]!,a[1]!+t*dz-ss[1]!);
  };
  const det=(a:readonly number[],b:readonly number[],p:readonly number[])=>(b[0]!-a[0]!)*(p[1]!-a[1]!)-(b[1]!-a[1]!)*(p[0]!-a[0]!);
  for(let i=1;i<fence.length;i++){
   const a=fence[i-1]!,b=fence[i]!;
   for(let j=0;j<=32;j++){
    const t=j/32,p=[a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])];
    for(const tri of all){
     const x=tri[0]!,y=tri[1]!,z=tri[2]!,d=[det(x,y,p),det(y,z,p),det(z,x,p)];
     if(d.every(s=>s>0)||d.every(s=>s<0)||Math.min(dot(x,y,p),dot(y,z,p),dot(z,x,p))<=.56)throw new Error("Front fence overlaps archived street clearance");
    }
   }
  }
 });
});
