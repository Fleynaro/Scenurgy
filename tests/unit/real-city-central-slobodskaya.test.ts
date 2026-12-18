import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawCentralSlobodskaya as draw,centralSlobodskayaSource as src,centralSlobodskayaCells as cells,centralSlobodskayaHouses as houses} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-slobodskaya";
import {archiveDistrict} from "../../asset-packs/real-cities/perm/kondratovo/area/draw";
import type {AreaTile} from "../../asset-packs/real-cities/perm/kondratovo/area/types";
import type {GalleryMesh} from "@scenurgy/asset-sdk";
import old from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/archive-inventory.json";
import existing from "../../asset-packs/real-cities/perm/kondratovo/area/owners.json";
import bulk from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-archive/survey.json";

describe("The Centralnaya/Slobodskaya eastern continuation from the existing district",()=>{
 it("continues at the exact displayed archive cap and uses the actual public junction",()=>{
  expect(src.segments.map(p=>p.id)).toEqual(["3495707","16017385"]);
  const archive=old.streets.find(s=>s.id==="3495707")!;
  expect(src.connectionCm).toEqual(archive.lines!.at(-1)!.at(-1));
  expect(src.segments[0]!.points[0]).toEqual(src.connectionCm.map(x=>x/100));
  expect(src.segments[0]!.points).toContainEqual(src.segments[1]!.points[0]);
  expect(src.segments[1]!.points.at(-1)).toEqual([691.10598,-499.54293]);
  expect(src.sourceResidualM).toBeLessThan(.002);
  expect(src.roadLengthM).toBe(693.424);
 });
 it("supports an unbroken lane across the physically shared legacy and new cap",()=>{
  const existingRoad=old.streets.find(s=>s.id==="3495707")!;
  const legacy=archiveDistrict([{...old,buildings:[],streets:[existingRoad]} as unknown as AreaTile],new Set(),false).meshes;
  const extension=new Survey("near");draw(extension,undefined,false,false);
  const newRoad=extension.model().meshes;
  const covers=(meshes:readonly GalleryMesh[],x:number,z:number)=>meshes.some(m=>{
   for(let i=0;i<m.indices.length;i+=3){
    const tri=[m.indices[i]!,m.indices[i+1]!,m.indices[i+2]!].map(k=>[m.positions[3*k]!,m.positions[3*k+2]!]);
    const q=tri.map(([a,b],k)=>{
     const [c,d]=tri[(k+1)%3]!;
     return (c!-a!)*(z-b!)-(d!-b!)*(x-a!);
    });
    const tolerance=tri.map(([a,b],k)=>{
     const [c,d]=tri[(k+1)%3]!;return .0005*Math.hypot(c!-a!,d!-b!);
    });
    if(q.every((n,k)=>n>=-tolerance[k]!)||q.every((n,k)=>n<=tolerance[k]!))return true;
   }
   return false;
  });
  const [x,z]=src.connectionCm.map(q=>q/100);
  const previous=existingRoad.lines![0]!.at(-2)!;
  const dx=x!-previous[0]!/100,dz=z!-previous[1]!/100,len=Math.hypot(dx,dz),tx=dx/len,tz=dz/len;
  for(const lateral of [-2,0,2])for(const offset of [-.08,-.02,-.005,0,.005,.02,.08]){
   const X=x!+tx*offset+tz*lateral,Z=z!+tz*offset-tx*lateral;
   expect(covers(legacy,X,Z)||covers(newRoad,X,Z)).toBe(true);
  }
  expect(covers(legacy,x!-.1*tx,z!-.1*tz)).toBe(true);
  expect(covers(newRoad,x!+.1*tx,z!+.1*tz)).toBe(true);
 });
 it("assigns each authored source group one owner with measured volumes",()=>{
  const earlier=new Set([...Object.keys(existing),...Object.keys(bulk.owners)]);
  const found=new Set<string>();
  for(const item of src.owners){
   expect(earlier.has(item.id)||found.has(item.id)).toBe(false);found.add(item.id);
  }
  expect(Object.keys(houses).sort()).toEqual([...found].sort());
  expect(src.owners.filter(o=>o.kind==="urban-residential")).toHaveLength(29);
  expect(draw(new Survey("near"))).toEqual({groups:57,sourceHeights:96,footprints:0,roadTriangles:50});
 });
 it("uses caps only in overview and keeps all roads when archive-only buildings are hidden",()=>{
  const full=new Survey("far"),overview=new Survey("far"),road=new Survey("far"),roadOverview=new Survey("far");
  expect(draw(overview,undefined,true)).toEqual(draw(full));
  const triangleCount=(s:Survey)=>s.model().meshes.reduce((total,m)=>total+m.indices.length/3,0);
  expect(triangleCount(overview)).toBeLessThan(triangleCount(full));
  for(const [s,summary] of [[road,draw(road,undefined,false,false)],[roadOverview,draw(roadOverview,undefined,true,false)]] as const){
   expect(summary).toEqual({groups:0,sourceHeights:0,footprints:0,roadTriangles:50});
   expect(triangleCount(s)).toBe(50);
  }
 });
 it("retains complete building and road coverage across 12 stream cells",()=>{
  const full=draw(new Survey("near")), chunks=cells.map(cid=>draw(new Survey("far"),cid));
  expect(cells).toHaveLength(12);
  for(const k of ["groups","sourceHeights","footprints","roadTriangles"] as const)expect(chunks.reduce((n,r)=>n+r[k],0)).toBe(full[k]);
  expect(draw(new Survey("near"),"x50-z50")).toEqual({groups:0,sourceHeights:0,footprints:0,roadTriangles:0});
 });
});
