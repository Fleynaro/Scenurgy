import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {owner as eight} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/drafts-south-central/g57227805";
import {owner as brick} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/drafts-south-central/g4320026988";
import {sadovoeEightPublicEvidence as ev} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/drafts-south-central/no-eight-public-annex";
import {drawSadovoeEightPublicEntry, sadovoeEightPublicEntryGeometry as g} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/streets/sadovoe-eight-public-entry";
const ownerPoints=(o:typeof eight,prefix:string,mode:"panorama"|"archive",lod:"near"|"mid"|"far"="near")=>{
 const s=new Survey(lod);o.place(s,mode);return s.model().meshes.flatMap(m=>(m.surfaces??[]).filter(r=>r.part.includes(prefix)).flatMap(r=>Array.from(m.indices.subarray(r.firstIndex,r.firstIndex+r.indexCount)).map(i=>[m.positions[3*i]!,m.positions[3*i+1]!,m.positions[3*i+2]!])));
};
const tris=(s:Survey)=>s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
describe("the Sadovoe no. 8 streetside annex (not inside the school)",()=>{
 it("takes both observed shells from the original owner rings and retains heights in archive mode",()=>{
  const ann=eight.config.group.parts.find(p=>p.id===ev.annex)!;
  expect(eight.config.group.id).toBe("57227805");expect(brick.config.group.id).toBe(ev.shed);
  expect(ann.h).toBe(3);expect(ann.polys[0]!.rings[0]).toEqual([[20706,-30556],[20484,-33064],[18861,-32905],[19115,-30429]]);
  const a=ownerPoints(eight,".p"+ev.annex+".s0.roof","archive"),p=ownerPoints(eight,".p"+ev.annex+".s0.roof","panorama");
  expect(a.length).toBeGreaterThan(0);
  expect(new Set(a.map(v=>v[1]))).toEqual(new Set([3]));
  expect(Math.max(...p.map(v=>v[1]!))).toBeCloseTo(5.86,5);
  expect(p.map(v=>[v[0],v[2]])).toEqual(a.map(v=>[v[0],v[2]]));
 });
 it("places the visible landing and curved canopy only on the two witnessed facades",()=>{
  expect(ownerPoints(eight,"annex.e0.canopy","panorama").length).toBeGreaterThan(50);
  expect(ownerPoints(eight,"annex.e1.canopy","panorama").length).toBeGreaterThan(50);
  expect(ownerPoints(eight,"annex.e2.","panorama")).toHaveLength(0);
  expect(ownerPoints(eight,"annex.e0.canopy","archive")).toHaveLength(0);
  expect(ownerPoints(eight,"annex.e0.canopy","panorama","far")).toHaveLength(0);
  expect(ownerPoints(brick,"no8.streetBrick","panorama").length).toBeGreaterThan(100);
 });
 it("connects the original 23 m approach while excluding roads, footprint and fenced site",()=>{
  expect(g.meters).toBeGreaterThan(23);expect(g.areaM2.apron).toBeGreaterThan(175);
  expect(g.areaM2.turf).toBeGreaterThan(50);expect(g.sourcePathSeamM).toBe(0);
  expect(g.existingSurfaceOverlapM2).toBe(0);expect(g.schoolOverlapM2).toBe(0);expect(g.footprintOverlapM2).toBe(0);
  const n=new Survey("near"),m=new Survey("mid"),f=new Survey("far");
  expect(drawSadovoeEightPublicEntry(n).planters).toBe(2);
  expect(drawSadovoeEightPublicEntry(m).planters).toBe(2);
  expect(drawSadovoeEightPublicEntry(f).planters).toBe(0);
  expect(tris(n)).toBeGreaterThan(tris(m));expect(tris(m)).toBeGreaterThan(tris(f));
  expect(drawSadovoeEightPublicEntry(new Survey("near"),"x1-z-4").planters).toBe(0);
 });
});
