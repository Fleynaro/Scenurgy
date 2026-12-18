import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {centralSlobodskayaHouses,drawCentralSlobodskaya} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-slobodskaya";
import {centralReviewedStreetOwners,placeReviewedCentralPublicFront} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-slobodskaya/reviewed-street-front";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-slobodskaya/source.json";
const parts=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces?.map(r=>r.part)??[]);
const triangleCount=(s:Survey)=>s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
const prefix="reviewed";
describe("Two Centralnaya observed street fronts",()=>{
 it("adds two separate bounded owners with public-front proportions and real roof silhouettes",()=>{
  const keys=["5518419477","1580381274"] as const;
  expect(centralReviewedStreetOwners).toEqual(expect.arrayContaining([...keys]));
  for(const id of keys){
   const prior=new Survey("near"),revised=new Survey("near"),house=centralSlobodskayaHouses[id];
   const first=house.placeBase(prior),result=placeReviewedCentralPublicFront(revised,id,house);
   expect(result.sourceGroup).toEqual(first.sourceGroup);
   expect(result.sourceVolumes).toBe(first.sourceVolumes);expect(result.maxHeightM).toBe(first.maxHeightM);
   const ranges=parts(revised).filter(k=>k.startsWith(`${prefix}${id}.`));
   expect(ranges.some(k=>k.includes("observedGlass"))).toBe(true);
   expect(ranges.some(k=>k.includes("hipOrPitch"))).toBe(true);
   expect(ranges.some(k=>k.includes("visibleEntry"))).toBe(id==="1580381274");
   expect(revised.model().meshes.every(m=>m.positions.every(Number.isFinite))).toBe(true);
   expect(revised.model().meshes.flatMap(m=>[...m.positions].filter((_,i)=>i%3===1)).some(y=>y>first.maxHeightM)).toBe(true);
   // The extension did not touch the independently used unreviewed face or old strict mesh.
   expect(parts(revised).filter(k=>k.startsWith(`rough${id}.p0.d0.r0.w3.`)).sort()).toEqual(parts(prior).filter(k=>k.startsWith(`rough${id}.p0.d0.r0.w3.`)).sort());
   const strict=new Survey("near");house.place(strict,"archive");
   expect(parts(strict).every(x=>!x.startsWith(prefix))).toBe(true);
  }
 });
 it("never participates in source overview or the archive-building visibility filter",()=>{
  const cap=new Survey("far"),hidden=new Survey("near"),off=new Survey("near"),on=new Survey("near");
  const normal=drawCentralSlobodskaya(on);expect(drawCentralSlobodskaya(off,undefined,false,true,false)).toEqual(normal);
  expect(parts(off).every(x=>!x.startsWith(prefix))).toBe(true);expect(parts(on).some(x=>x.startsWith(prefix))).toBe(true);
  expect(drawCentralSlobodskaya(cap,undefined,true)).toEqual(normal);expect(parts(cap).some(x=>x.startsWith(prefix))).toBe(false);
  expect(drawCentralSlobodskaya(hidden,undefined,false,false).roadTriangles).toBe(normal.roadTriangles);expect(parts(hidden).every(x=>x.startsWith("centralSlobodskaya."))).toBe(true);
  expect(triangleCount(on)-triangleCount(off)).toBeLessThan(4900);
 });
 it("keeps independent near/mid/far details under each existing game-cell owner",()=>{
  for(const id of centralReviewedStreetOwners){
   const entry=source.owners.find(x=>x.id===id)!;
   expect(entry).toBeDefined();
   for(const lod of ["near","mid","far"] as const){
    const scene=new Survey(lod);drawCentralSlobodskaya(scene,entry.cell,false);
    expect(parts(scene).some(k=>k.startsWith(`${prefix}${id}.`)&&k.includes(id==="2241470728"?"verandaArch":"hipOrPitch"))).toBe(true);
    if(lod==="far")expect(parts(scene).some(k=>k.includes("entranceCanopy"))).toBe(false);
   }
  }
 });
});
