
import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSuvorovaRoadside,suvorovaRoadsideEvidence,suvorovaRoadsideGeometry,suvorovaRoadsideSpan} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9904/suvorova-south-seam/roadside";
import {drawSuvorovaSouthSeam,suvorovaSouthSeamCells,suvorovaSouthSeamBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9904/suvorova-south-seam";
const draw=(lod:"near"|"mid"|"far",cell?:string)=>{
 const s=new Survey(lod),stats=drawSuvorovaRoadside(s,cell),m=s.model();
 const refs=m.meshes.flatMap(mesh=>(mesh.surfaces??[]).map(r=>({mesh,r})));
 const points=(key:RegExp)=>refs.filter(x=>key.test(x.r.part)).flatMap(({mesh,r})=>Array.from({length:r.indexCount},(_,ix)=>{
  const t=mesh.indices[r.firstIndex+ix]!*3;return [mesh.positions[t]!,mesh.positions[t+1]!,mesh.positions[t+2]!] as const;
 }));
 return {stats,refs,points};
};
describe("Suvorova roadside skyline in 9904",()=>{
 it("uses four photo-fit supports and keeps their bases grounded in the matched cell",()=>{
  const near=draw("near");
  expect(near.stats.supports).toBe(4);
  expect(near.stats.greenPieces).toBeGreaterThan(10);
  expect(suvorovaRoadsideGeometry.grassM2).toBeCloseTo(98.839218,5);
  for(const p of suvorovaRoadsideEvidence.positions){
   expect(p.views.length).toBeGreaterThanOrEqual(2);
   const id=suvorovaRoadsideGeometry.supports[p.id as keyof typeof suvorovaRoadsideGeometry.supports];
   expect(suvorovaSouthSeamCells).toContain(id);
   const b=suvorovaSouthSeamBounds[id]!, xyz=near.points(new RegExp(p.id+"\\.mast$"));
   expect(Math.min(...xyz.map(v=>v[1]))).toBeCloseTo(-.035,2);
   expect(Math.max(...xyz.map(v=>v[1]))).toBeCloseTo(p.height,2);
   expect(xyz.every(v=>v[0]>=b[0]!&&v[2]>=b[1]!&&v[0]<=b[2]!&&v[2]<=b[3]!)).toBe(true);
  }
 });
 it("joins only the confirmed eastern span, with a matching endpoint on both low-detail cells",()=>{
  const near=draw("near"),mid=draw("mid"),far=draw("far");
  expect(suvorovaRoadsideSpan).toHaveLength(3);
  const pts=near.points(/\.wire\./);
  for(const {from,to} of suvorovaRoadsideSpan){
   for(const e of [from,to]){
    expect(pts.some(v=>Math.hypot(v[0]-e[0],v[1]-e[1],v[2]-e[2])<.016)).toBe(true);
    expect(near.points(/\.terminal\./).some(v=>Math.hypot(v[0]-e[0],v[1]-e[1],v[2]-e[2])<.035)).toBe(true);
   }
  }
  expect(near.stats.cablePieces).toBeGreaterThan(mid.stats.cablePieces);
  expect(far.stats.cablePieces).toBe(0);
  expect(near.stats.cablePieces).toBeGreaterThan(0);
  const eastA=draw("near","x6-z-9").points(/\.wire\./),eastB=draw("near","x7-z-9").points(/\.wire\./);
  expect(eastA.some(a=>eastB.some(b=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])<.009))).toBe(true);
  const overview=new Survey("far");drawSuvorovaSouthSeam(overview,undefined,true);
  expect(overview.model().meshes.some(m=>m.surfaces!.some(s=>s.part.includes("southRoadside")))).toBe(false);
 });
});
