import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {northwestHousing as src} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
import {drawBlueShosseynayaPlan,drawTealShosseynayaMainRoof,paintTealObservedMainWall,shosseynayaBlueTealEvidence as e} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/shosseynaya-blue-and-teal";
function square([a,b,c,d,e,f]:readonly number[]){return Math.abs((c!-a!)*(f!-b!)-(d!-b!)*(e!-a!))/2;}
function measures(s:Survey){
 let home=0,aux=0,peak=0,auxPeak=0;
 for(const m of s.model().meshes)for(const r of m.surfaces??[]){
  const homeRoof=r.part.endsWith(".roof"),auxRoof=r.part.endsWith(".uncertain-auxiliary");
  if(!homeRoof&&!auxRoof)continue;
  for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i+=3){
   const f=[0,1,2].map(j=>m.indices[i+j]!*3);
   const area=square(f.flatMap(k=>[m.positions[k]!,m.positions[k+2]!]));
   const h=Math.max(...f.map(k=>m.positions[k+1]!));
   if(homeRoof){home+=area;peak=Math.max(peak,h);}
   else{aux+=area;auxPeak=Math.max(auxPeak,h);}
  }
 }
 return {home,aux,peak,auxPeak};
}
describe("Two panorama-matched colored Shosseynaya homes",()=>{
 it("builds the blue roof exactly over the formerly flat residential outline",()=>{
  const b=src[e.blue.id]!,old=b.plans.reduce((n,t)=>n+square(t),0),a=new Survey("near");
  expect(drawBlueShosseynayaPlan(a,e.blue.id,b.plans,[670,1260])).toBe(true);
  const m=measures(a);expect(m.home).toBeCloseTo(old,3);expect(m.peak).toBeCloseTo(5.86,3);
  expect(m.aux).toBe(0);
  expect(b.tops.every(t=>t[0]===6)).toBe(true);
 });
 it("keeps the original adjacent roofs at 3 m, without overlapping the new main slope",()=>{
  for(const lod of ["near","mid","far"] as const){
   const s=new Survey(lod);
   expect(drawTealShosseynayaMainRoof(s,e.teal.id,[650,1275])).toBe(true);
   const m=measures(s);expect(m.home+m.aux).toBeCloseTo(e.archive.tealWholeProjectedArea,1);
   expect(m.home).toBeGreaterThan(140);expect(m.aux).toBeGreaterThan(56);
   expect(m.peak).toBeCloseTo(5.51,3);expect(m.auxPeak).toBe(3);
  }
  const s=new Survey("near"),a=src[e.teal.id]!.walls[6]!,w=[a[0]!,a[1]!,a[2]!,a[3]!,a[4]!,a[5]!] as const;
  expect(paintTealObservedMainWall(s,e.teal.id,6,w,[0,0])).toBe(true);
  expect(paintTealObservedMainWall(s,e.teal.id,0,w,[0,0])).toBe(false);
 });
});
