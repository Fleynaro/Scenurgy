import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {northwestHousing as src} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
import {drawWestTimberPlanOwners,drawWestTimberRoofs,paintWestTimberMeasured,shosseynayaWestTimberEvidence as p} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/shosseynaya-west-timber-lane";
function square([a,b,c,d,e,f]:readonly number[]){return Math.abs((c!-a!)*(f!-b!)-(d!-b!)*(e!-a!))/2;}
describe("West Shosseynaya source-tethered cottages",()=>{
 it("covers all four archive roof footprints exactly, including plans without any original height",()=>{
  for(const s of p){
   const g=src[s.id]!,o=[g.bounds[0],g.bounds[1]] as const,raw=s.cap===null?g.plans:g.tops.filter(t=>t[0]===s.cap).map(t=>t.slice(1));
   const a=raw.reduce((sum,r)=>sum+square(r),0),d=new Survey("near");
   const drawn=s.cap===null?drawWestTimberPlanOwners(d,s.id,g.plans,o):drawWestTimberRoofs(d,s.id,g.tops,o);
   expect(drawn).toBe(true);
   let area=0,peak=0;
   for(const m of d.model().meshes)for(const r of m.surfaces??[]){
    if(!r.part.endsWith(".roof"))continue;
    for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i+=3){
     const idx=[0,1,2].map(j=>m.indices[i+j]!*3);
     area+=square(idx.flatMap(n=>[m.positions[n]!,m.positions[n+2]!]));
     peak=Math.max(peak,...idx.map(n=>m.positions[n+1]!));
    }
   }
   expect(area).toBeCloseTo(a,3);
   expect(peak).toBeCloseTo(Math.max(...s.profile.map(c=>c[1])),3);
   if(s.cap===null)expect(g.plans.length).toBeGreaterThan(0);
  }
  expect(p.filter(s=>s.cap===null)).toHaveLength(2);
 });
 it("keeps the garage closed and restricted to the documented timber parcel",()=>{
  const d=new Survey("near"),a=p[0]!;
  const [lo,hi,x,z,X,Z]=src[a.id]!.walls[3]!;
  const w=[lo!,hi!,x!,z!,X!,Z!] as const;
  expect(paintWestTimberMeasured(d,a.id,3,w,[0,0])).toBe(true);
  expect(paintWestTimberMeasured(d,"other",3,w,[0,0])).toBe(false);
  expect(d.model().meshes.some(m=>m.surfaces?.some(s=>s.part.includes("closedGarageDoor")))).toBe(true);
 });
});
