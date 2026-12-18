import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {vodCivicStairsFrame,vodCivicStairsCapHeight} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/kamskaya-vodoprovodnaya-civic-stairs";
import {drawVodStorefront,vodStorefrontCellBounds,vodStorefrontSource as source} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/kamskaya-vodoprovodnaya-storefront";

const parts=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces??[]);
const draw=(lod:"near"|"mid"|"far",cell?:string)=>{const s=new Survey(lod);return {r:drawVodStorefront(s,cell),s};};
describe("Vodoprovodnaya no. 1 upper shop approach",()=>{
 it("ties the public apron exactly to the unmodified civic terrace, far from its stock endpoints",()=>{
  const {a,u,n,length}=vodCivicStairsFrame;
  expect(source.walkRef).toEqual(["5923237",201]);expect(source.baseM).toBe(vodCivicStairsCapHeight);
  for(const [j,t] of source.walkStationsM.entries()){
   const [e,z]=source.contacts[j]!;
   expect(Math.hypot(e!-a[0]-u[0]*t-n[0]*source.walkSideM,z!-a[1]-u[1]*t-n[1]*source.walkSideM)).toBeLessThan(.000003);
   expect(t).toBeGreaterThan(7.6);expect(t).toBeLessThan(length-9.6);
  }
  expect(source.apronAreaM2).toBeGreaterThan(100);expect(source.apronAreaM2).toBeLessThan(150);
 });
 it("fits two independent public camera rays to the same original pod opening",()=>{
  expect(source.shellRefs).toEqual([["6982851160",963],["4499840500",967]]);
  const [a,b]=source.doorWitness;
  expect(a!.sample).not.toEqual(b!.sample);
  expect(Math.abs(a!.stationM-b!.stationM)).toBeLessThan(.1);
  expect(Math.abs(a!.stationM-2.745)).toBeLessThan(.07);
  expect(source.doorWitness.every(v=>v.wallErrorM<.05)).toBe(true);
 });
 it("supplies each 96 m cell once, with named geometry and no distant overview or archive duplication",()=>{
  const all=draw("near"),ids=Object.keys(vodStorefrontCellBounds);
  expect(ids.sort()).toEqual(["x2-z1","x2-z2","x3-z2"]);
  const cells=ids.map(id=>draw("near",id));
  for(const k of Object.keys(all.r) as (keyof typeof all.r)[])expect(cells.reduce((sum,c)=>sum+c.r[k],0)).toEqual(all.r[k]);
  expect(parts(all.s).every(x=>x.part.startsWith("kondratovo.vodStorefront."))).toBe(true);
  for(const [overview,panorama] of [[true,true],[false,false]]){
   const s=new Survey("near");drawVodStorefront(s,undefined,overview,panorama);expect(s.model().meshes).toHaveLength(0);
  }
 });
 it("sustains the connected four stairs, guardrails, door and separate one-piece slope across LODs",()=>{
  const [a,b,c]=(["near","mid","far"] as const).map(l=>draw(l));
  for(const x of [a!,b!,c!]){
   expect(x.r.risers).toBe(4);expect(x.r.leaves).toBe(2);expect(x.r.ramp).toBe(1);
   expect(parts(x.s).some(p=>p.part==="kondratovo.vodStorefront.ramp.deck")).toBe(true);
  }
  const triangles=(s:Survey)=>s.model().meshes.reduce((sum,m)=>sum+m.indices.length/3,0);
  expect(triangles(a!.s)).toBeLessThan(1800);
  expect(triangles(c!.s)).toBeLessThan(triangles(a!.s));
  expect(source.landingM-source.baseM).toBeCloseTo(.55,4);
 });
 it("faces the actual street; not one of the pod's reversed or buried faces",()=>{
  const [a,b]=source.wallFrames[0]!.normal;
  for(const m of draw("near").s.model().meshes){
   for(const p of m.surfaces??[])if(p.part.includes(".entrance.leaf")){
    let facing=0;for(let i=p.firstIndex;i<p.firstIndex+p.indexCount;i++){
     const ix=m.indices[i]!*3;
     if(m.normals![ix]!*a!+m.normals![ix+2]!*b!>.99)facing++;
    }
    expect(facing).toBeGreaterThan(5);
   }
  }
 });
});
