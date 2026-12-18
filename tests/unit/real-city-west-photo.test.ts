import {expect,it} from "vitest";
import {Survey,type LOD} from "../../asset-packs/real-cities/construction/observed-model";
import {areaTiles} from "../../asset-packs/real-cities/perm/kondratovo/area/catalog.generated";
import {drawWestPhotoHouses,westPhotoHouses} from "../../asset-packs/real-cities/perm/kondratovo/chunks/area-west-photo";
import type {VerifiedSource} from "../../asset-packs/real-cities/perm/kondratovo/construction/observed-frontage";

const inputs=import.meta.glob<{default:VerifiedSource}>("../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/west-photo-houses/*.source.json",{eager:true});
const range=(s:Survey)=>s.model().meshes.flatMap(m=>(m.surfaces??[]).map(p=>p.part));
it("keeps the two exact archive plans but does not make a photo elevation an archive value",()=>{
 const tile=areaTiles.find(t=>t.key==="15/21490/9902")!;
 for(const {default:{id,refs,parts}} of Object.values(inputs)){
  expect(tile.buildings.find(x=>x.id===id)).toEqual({id,refs,parts});
  expect(parts.every(p=>p.h===null)).toBe(true);
 }
 for(const house of westPhotoHouses){
  const a=new Survey("near"),p=new Survey("near");
  const fa=house.place(a,"archive"),fp=house.place(p,"panorama");
  expect(fa.archiveMissingHeight).toBe(1);
  expect(fa.displayedRoofMaxM).toBe(0);
  expect(fp.archiveMissingHeight).toBe(1);
  expect(fp.displayedRoofMaxM).toBeGreaterThan(10);
  expect(fp.displayedRoofMaxM).toBeLessThan(16.1);
  expect(range(a).every(k=>k.endsWith(".footprint"))).toBe(true);
  for(const m of a.model().meshes)
   expect([...m.positions].filter((_,j)=>j%3===1).every(y=>Math.abs(y-.013)<.00001)).toBe(true);
 }
});
it("closes the measured height step independently of the cropped-gable house",()=>{
 const p=new Survey("near");drawWestPhotoHouses(p);
 const ids=range(p);
 expect(ids.some(x=>x.startsWith("kondratovo.1580474854.")&&x.includes(".roofRiser"))).toBe(true);
 expect(ids.some(x=>x.startsWith("kondratovo.1580474854.")&&x.includes(".foldedRoof"))).toBe(true);
 expect(ids.some(x=>x.startsWith("kondratovo.1580474634.")&&x.includes(".eastCrossGable"))).toBe(true);
 expect(ids.some(x=>x.startsWith("kondratovo.1580474634.")&&x.includes(".roofRiser"))).toBe(false);
});
it("keeps both full silhouettes finite and individually identified in each LOD",()=>{
 const counts:Record<LOD,number>={near:0,mid:0,far:0};
 for(const lod of ["near","mid","far"] as const){
  const s=new Survey(lod);const f=drawWestPhotoHouses(s);
  expect(f.westPhotoOwnerCount).toBe(2);
  for(const mesh of s.model().meshes){
   expect(mesh.positions.every(Number.isFinite)).toBe(true);
   expect(mesh.normals?.every(Number.isFinite)).toBe(true);
   expect(mesh.indices.length%3).toBe(0);
   expect(mesh.surfaces?.reduce((n,x)=>n+x.indexCount,0)).toBe(mesh.indices.length);
   counts[lod]+=mesh.indices.length/3;
  }
  for(const owner of westPhotoHouses)expect(range(s).some(k=>k.startsWith("kondratovo."+owner.id+".")&&k.endsWith(".foldedRoof"))).toBe(true);
 }
 expect(counts.near).toBeGreaterThan(counts.mid);
 expect(counts.mid).toBeGreaterThan(counts.far);
 expect(counts.far).toBeLessThan(950);
});
