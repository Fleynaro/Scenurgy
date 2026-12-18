import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {centralSlobodskayaHouses as houses} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-slobodskaya";
import {firstCentralTownhouseEvidence as receipt} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-slobodskaya/first-central-townhouse-evidence";
import {placeReviewedCentralPublicFront} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-slobodskaya/reviewed-street-front";
import {centralTownhouseApproachSource as approach,centralTownhouseApproachCells as cells,drawCentralTownhouseApproach as draw} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-townhouse-approach";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-slobodskaya/source.json";
const ranges=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces?.map(r=>r.part)??[]),tris=(s:Survey)=>s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
const asphalt=Object.values(source.triangles).flat();
const covered=(x:number,z:number)=>asphalt.some(t=>{
 const s=t.map((a,i)=>{const b=t[(i+1)%3]!;return (b[0]!-a[0]!)*(z*1000-a[1]!)-(b[1]!-a[1]!)*(x*1000-a[0]!);});
 return s.every(v=>v>0)||s.every(v=>v<0);
});
describe("Three independent west Centralnaya connected townhouse owners",()=>{
 it("preserves source volumes and heights on the strict models, never merging or inventing owners",()=>{
  expect(Object.keys(receipt).sort()).toEqual(["1580399444","1580399684","1580399864"]);
  for(const [id,p] of Object.entries(receipt)){
   const h=houses[id as keyof typeof houses],a=new Survey("near"),f=new Survey("far"),raw=new Survey("near");
   const old=h.place(raw,"archive"),newModel=placeReviewedCentralPublicFront(a,id,h);placeReviewedCentralPublicFront(f,id,h);
   expect(p.photo).toHaveLength(2);expect(newModel.sourceGroup).toBe(id);expect(old.sourceVolumes).toBe(newModel.sourceVolumes);expect(old.maxHeightM).toBe(newModel.maxHeightM);
   expect(ranges(a).some(x=>x.startsWith(`reviewed${id}.`)&&x.includes("observedGlass"))).toBe(true);
   expect(ranges(f).some(x=>x.startsWith(`reviewed${id}.`)&&x.includes("hipOrPitch"))).toBe(true);
   expect(ranges(raw).every(x=>!x.startsWith(`reviewed${id}.`))).toBe(true);
   if(id==="1580399444")expect(ranges(a).some(x=>x.startsWith("reviewed1580399444.p0.d0.r0.w1.observedDarkEndPlinth"))).toBe(true);
  }
 });
 it("draws only surveyed roadside greens and the visible fence span outside existing asphalt",()=>{
  expect(cells).toEqual(["x5-z-2"]);expect(approach.approach).toEqual(["16017385","3495707"]);
  const n=new Survey("near"),f=new Survey("far"),o=new Survey("far");
  expect(draw(n,cells[0])).toEqual({verges:2,fences:1,brush:2});expect(draw(f,cells[0])).toEqual({verges:2,fences:1,brush:0});
  expect(draw(o,cells[0],true)).toEqual({verges:0,fences:0,brush:0});expect(tris(f)).toBeLessThan(tris(n));
  expect(tris(n)).toBeLessThan(500);
  for(const q of Object.values(approach.cells).flat())for(const p of q.rings.flat())expect(covered(p[0]!/100,p[1]!/100)).toBe(false);
 });
});
