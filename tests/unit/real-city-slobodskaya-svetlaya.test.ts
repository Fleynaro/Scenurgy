import {describe,it,expect} from "vitest";
import type {GalleryMesh} from "@scenurgy/asset-sdk";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSlobodskayaSvetlaya as draw,slobodskayaSvetlayaSource as src,slobodskayaSvetlayaCells as cells,slobodskayaSvetlayaHouses as houses} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/slobodskaya-svetlaya";
import {drawCentralSlobodskaya as beforeDraw,centralSlobodskayaSource as before} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-slobodskaya";
import existing from "../../asset-packs/real-cities/perm/kondratovo/area/owners.json";
import bulk from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-archive/survey.json";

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
describe("Slobodskaya continuation and the two real Svetlaya branches",()=>{
 it("continues the preceding cap to Sportivnaya and stops Svetlaya on its two original endpoints",()=>{
  expect(src.segments.map(p=>p.id)).toEqual(["16017385","12000279"]);
  const old=before.segments.at(-1)!;
  expect(src.connectionM).toEqual(old.points.at(-1));
  expect(src.segments[0]!.points[0]).toEqual(src.connectionM);
  expect(src.segments[0]!.points.at(-1)).toEqual([731.75775,-597.35184]);
  const light=src.segments[1]!.points;
  expect(light[0]).toEqual([650.43537,-517.64457]);
  expect(light).toContainEqual(src.connectionM);
  expect(light.at(-1)).toEqual([801.29226,-453.13494]);
  expect(src.features).toEqual({16017385:118,12000279:128,16164372:112});
  expect(src.roadLengthM).toBe(269.998);
 });
 it("supports the two-part road meshes at their physical join",()=>{
  const old=new Survey("near"),next=new Survey("near");
  beforeDraw(old,undefined,false,false);draw(next,undefined,false,false);
  const a=old.model().meshes,b=next.model().meshes;
  const [x,z]=src.connectionM,[u,v]=before.segments.at(-1)!.points.at(-2)!;
  const dx=x!-u!,dz=z!-v!,len=Math.hypot(dx,dz),tx=dx/len,tz=dz/len;
  for(const lateral of [-2,0,2])for(const offset of [-.08,-.02,-.005,0,.005,.02,.08]){
   const X=x!+tx*offset+tz*lateral,Z=z!+tz*offset-tx*lateral;
   expect(covers(a,X,Z)||covers(b,X,Z)).toBe(true);
  }
  expect(covers(a,x!-.1*tx,z!-.1*tz)).toBe(true);
  expect(covers(b,x!+.1*tx,z!+.1*tz)).toBe(true);
 });
 it("keeps all 21 archive owners unique with 23 measured parts",()=>{
  const found=new Set([...Object.keys(existing),...Object.keys(bulk.owners),...before.owners.map(o=>o.id)]);
  for(const item of src.owners){expect(found.has(item.id)).toBe(false);found.add(item.id);}
  expect(src.owners.filter(o=>o.kind==="urban-residential")).toHaveLength(9);
  expect(Object.keys(houses).sort()).toEqual(src.owners.map(o=>o.id).sort());
  expect(draw(new Survey("near"))).toEqual({groups:21,sourceHeights:23,footprints:0,roadTriangles:18});
 });
 it("uses caps only in overview and preserves the road in both archive visibility modes",()=>{
  const full=new Survey("far"),overview=new Survey("far"),road=new Survey("far"),roadOverview=new Survey("far");
  expect(draw(overview,undefined,true)).toEqual(draw(full));
  const triangleCount=(s:Survey)=>s.model().meshes.reduce((total,m)=>total+m.indices.length/3,0);
  expect(triangleCount(overview)).toBeLessThan(triangleCount(full));
  for(const [s,summary] of [[road,draw(road,undefined,false,false)],[roadOverview,draw(roadOverview,undefined,true,false)]] as const){
   expect(summary).toEqual({groups:0,sourceHeights:0,footprints:0,roadTriangles:18});
   expect(triangleCount(s)).toBe(18);
  }
 });
 it("matches complete and streamed coverage across six game cells",()=>{
  const full=draw(new Survey("near")), chunks=cells.map(cid=>draw(new Survey("far"),cid));
  expect(cells).toHaveLength(6);
  for(const k of ["groups","sourceHeights","footprints","roadTriangles"] as const)expect(chunks.reduce((n,r)=>n+r[k],0)).toBe(full[k]);
  expect(draw(new Survey("near"),"x50-z50")).toEqual({groups:0,sourceHeights:0,footprints:0,roadTriangles:0});
 });
});
