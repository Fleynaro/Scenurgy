import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawBulkDistrictOwners} from "../../asset-packs/real-cities/perm/kondratovo/chunks/district-bulk-expansion";
import {drawSouthwestMidOverview} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-archive/overview";
import {southwestMidLoads as loads,southwestMidOwnerCells as cells} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-archive/cells";
import {southwestBaseProfile,southwestPanoramaBaselineIds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-archive/panorama-baseline";
import survey from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-archive/survey.json";

const positions=(s:Survey)=>s.model().meshes.flatMap(m=>Array.from(m.positions));
const span=(s:Survey)=>{const a=positions(s);return [0,1,2].flatMap(k=>{const b=a.filter((_,i)=>i%3===k);return [Math.min(...b),Math.max(...b)];});};
const triangles=(s:Survey)=>s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
describe("Southwest source-backed visual baseline",()=>{
 it("selects only five coarse reference overlays, retains all bounds, and does not invent roof heights",async()=>{
  expect(southwestPanoramaBaselineIds).toHaveLength(5);
  for(const id of southwestPanoramaBaselineIds){
   expect(loads[id]).toBeDefined();expect(southwestBaseProfile(id).baseFacade?.basis).toMatch(/2025-09-25.*14084.*\/ 14084/);
  }
  for(const [id,load] of Object.entries(loads)){
   const a=new Survey("near"),b=new Survey("near"),build=await load();build(a,"archive");build(b,"panorama");
   // These independently reviewed models may have real facade relief, an
   // exterior threshold or eave trim while preserving the original layout.
   if(id==="4804172896"||id==="6457134482"){
    const before=span(a),after=span(b);
    expect(after[3]!,id).toBeCloseTo(before[3]!,4);
    expect(before.every((v,i)=>Math.abs(v-after[i]!)<.20),id).toBe(true);
   }else expect(span(b),id).toEqual(span(a));
   const unknown=Object.values(survey.owners[id as keyof typeof survey.owners].partHeights).every(h=>h===null);
   if(unknown)expect(triangles(b)).toBe(triangles(a));
  }
 },12000);
 it("draws facades both in the per-cell and full view with no overview wall overlays",async()=>{
  const all=["near","mid","far"] as const;
  const stats=[];
  for(const lod of all){
   const b=new Survey(lod),legacy=new Survey(lod);
   const count=await drawBulkDistrictOwners(b);
   expect(count).toBe(120);expect(await drawBulkDistrictOwners(legacy,undefined,"archive")).toBe(count);
   stats.push(triangles(b));
   const arch=new Survey(lod);expect(drawSouthwestMidOverview(arch)).toBe(count);expect(triangles(arch)).toBeLessThan(triangles(legacy));
  }
  expect(stats[0]!).toBeGreaterThan(stats[2]!);
  const c="x7-z8",local=new Survey("near"),plain=new Survey("near");
  expect(await drawBulkDistrictOwners(local,c)).toBe(cells[c]!.length);
  expect(await drawBulkDistrictOwners(plain,c,"archive")).toBe(cells[c]!.length);
  expect(triangles(local)).toBeGreaterThan(triangles(plain));
 },12000);
});
