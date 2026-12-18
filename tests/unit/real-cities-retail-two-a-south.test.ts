import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {retailTwoA} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/southeast-first-pass/retail-two-a";
import {southTwoAEvidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/southeast-first-pass/retail-two-a-south";
const main=".2626850994.outline0.edge0.1.",side=".2626850994.outline0.edge0.2.";
const run=(lod:"near"|"mid"|"far",mode:"archive"|"panorama"="panorama")=>{
 const d=new Survey(lod),f=retailTwoA.place(d,mode),g=d.model().meshes;
 return {g,f,ids:g.flatMap(m=>(m.surfaces??[]).map(r=>String(r.part)))};
};
describe("Kondratovo's different public faces of Retail 2A",()=>{
 it.each(["near","mid","far"] as const)("keeps the continuous south material rows, verified leaves and eight steel piers on %s",lod=>{
  const {ids,f}=run(lod),archive=run(lod,"archive");
  expect(f.sourceGroup).toBe(southTwoAEvidence.group);
  expect(f.archivedParts).toBe(2);expect(f.displayedRoofMaxM).toBe(4);
  expect(f.displayedRoofMaxM).toBe(archive.f.displayedRoofMaxM);
  expect(ids.filter(x=>x.includes(main)&&/\.southPier\.\d+$/.test(x))).toHaveLength(8);
  expect(ids.filter(x=>x.includes(main)&&x.includes(".southDoor.")&&x.endsWith(".glass"))).toHaveLength(5);
  expect(ids.filter(x=>x.includes(side)&&x.includes(".southReturnPier.")&&!x.endsWith("Foot"))).toHaveLength(2);
  expect(ids.some(x=>x.includes(side)&&x.endsWith(".glass"))).toBe(false);
  expect(ids.filter(x=>x.includes(".southWhitePlaque"))).toHaveLength(1);
  expect(ids.filter(x=>x.includes(".southObservedShopWord.sha."))).toHaveLength(lod==="far"?0:4);
  expect(ids.filter(x=>x.includes(".southObservedShopWord")&&!x.includes(main))).toHaveLength(0);
  expect(archive.ids.some(x=>x.includes(".southMain")||x.includes(".southDoor."))).toBe(false);
  for(const id of [".5961131397.outline0.edge0.2.orangeCompositeSkin",".2626850994.outline0.edge0.0.closedPanel3"])
    expect(ids.some(x=>x.endsWith(id))).toBe(true);
 });
 it("keeps the full original geographic base/roof vertices and only admits plausible thin trim beyond its edge",()=>{
  const active=run("near"),archive=run("near","archive");
  function points(group:typeof active,part:(id:string)=>boolean) {
   return group.g.flatMap(m=>(m.surfaces??[]).filter(r=>part(String(r.part))).flatMap(r=>
    Array.from(m.indices.subarray(r.firstIndex,r.firstIndex+r.indexCount),i=>Array.from(m.positions.subarray(i*3,i*3+3)))));
  }
  const roof=(id:string)=>id.endsWith(".closedBase")||id.endsWith(".roof");
  expect(points(active,roof)).toEqual(points(archive,roof));
  const z=points(active,id=>id.includes(main)&&id.includes(".south")).map(p=>p[2]!);
  expect(Math.min(...z)).toBeGreaterThan(-362.88);
  expect(Math.max(...z)).toBeLessThan(-362.67);
 });
 it("reduces independent fine-geometry budgets at both distance switches",()=>{
  const n=(["near","mid","far"] as const).map(lod=>run(lod).g.reduce((n,m)=>n+m.indices.length/3,0));
  expect(n[0]).toBeGreaterThan(n[1]!);
  expect(n[1]).toBeGreaterThan(n[2]!);
 });
});
