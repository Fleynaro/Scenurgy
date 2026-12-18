import {describe,it,expect} from "vitest";
import type {GalleryMesh} from "@scenurgy/asset-sdk";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSportivnayaNikolskaya as draw,sportivnayaNikolskayaSource as src,sportivnayaNikolskayaCells as cells,sportivnayaNikolskayaHouses as houses} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/sportivnaya-nikolskaya";
import {drawSlobodskayaSvetlaya as beforeDraw,slobodskayaSvetlayaSource as before} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/slobodskaya-svetlaya";
import central from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-slobodskaya/source.json";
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
describe("Sportivnaya and the connected Nikolskaya development",()=>{
 it("continues the preceding cap, shares both archived street nodes and has no invented end",()=>{
  expect(src.segments.map(p=>p.id)).toEqual(["16017385","16164372","20325004","20325004","20325004"]);
  const old=before.segments[0]!;
  expect(src.connectionM).toEqual(old.points.at(-1));
  expect(src.segments[0]!.points[0]).toEqual(src.connectionM);
  expect(src.segments[1]!.points).toContainEqual(src.connectionM);
  expect(src.segments[2]!.points).toContainEqual(src.segments[0]!.points.at(-1));
  expect(src.segments[1]!.points.at(-1)).toEqual([829.88383,-555.38851]);
  expect(src.segments[4]!.points.at(-1)).toEqual([903.31503,-641.12647]);
  expect(src.sourcePages.map(row=>row.slice(0,2))).toEqual([["15/21491/9903",114],["15/21491/9904",8],["15/21492/9903",74]]);
  expect(src.roadLengthM).toBe(455.594);
 });
 it("supports continuous road coverage over the real join and both archive-page seams",()=>{
  const old=new Survey("near"),next=new Survey("near");
  beforeDraw(old,undefined,false,false);draw(next,undefined,false,false);
  const a=old.model().meshes,b=next.model().meshes;
  const [x,z]=src.connectionM,[u,v]=before.segments[0]!.points.at(-2)!;
  const dx=x!-u!,dz=z!-v!,len=Math.hypot(dx,dz),tx=dx/len,tz=dz/len;
  for(const lateral of [-2,0,2])for(const offset of [-.08,-.02,-.005,0,.005,.02,.08]){
   const X=x!+tx*offset+tz*lateral,Z=z!+tz*offset-tx*lateral;
   expect(covers(a,X,Z)||covers(b,X,Z)).toBe(true);
  }
  expect(src.joinGapsM).toHaveLength(2);
  for(const [left,right] of [[3,2],[2,4]]){
   const p=src.segments[left!]!.points.at(-1)!,q=src.segments[right!]!.points[0]!;
   expect(covers(b,(p[0]!+q[0]!)/2,(p[1]!+q[1]!)/2)).toBe(true);
  }
 });
 it("keeps all 38 archive owners unique with 38 measured parts",()=>{
  const found=new Set([...Object.keys(existing),...Object.keys(bulk.owners),...before.owners.map(o=>o.id),...central.owners.map(o=>o.id)]);
  for(const item of src.owners){expect(found.has(item.id)).toBe(false);found.add(item.id);}
  expect(src.owners.filter(o=>o.kind==="urban-residential")).toHaveLength(21);
  expect(Object.keys(houses).sort()).toEqual(src.owners.map(o=>o.id).sort());
  expect(draw(new Survey("near"))).toEqual({groups:38,sourceHeights:38,footprints:0,roadTriangles:44});
 });
 it("uses caps only in overview and preserves the road in both archive visibility modes",()=>{
  const full=new Survey("far"),overview=new Survey("far"),road=new Survey("far"),roadOverview=new Survey("far");
  expect(draw(overview,undefined,true)).toEqual(draw(full));
  const triangleCount=(s:Survey)=>s.model().meshes.reduce((total,m)=>total+m.indices.length/3,0);
  expect(triangleCount(overview)).toBeLessThan(triangleCount(full));
  for(const [s,summary] of [[road,draw(road,undefined,false,false)],[roadOverview,draw(roadOverview,undefined,true,false)]] as const){
   expect(summary).toEqual({groups:0,sourceHeights:0,footprints:0,roadTriangles:44});
   expect(triangleCount(s)).toBe(44);
  }
 });
 it("matches complete and streamed coverage across eight game cells",()=>{
  const all=draw(new Survey("near")), chunks=cells.map(cid=>draw(new Survey("far"),cid));
  expect(cells).toHaveLength(8);
  for(const k of ["groups","sourceHeights","footprints","roadTriangles"] as const)expect(chunks.reduce((n,r)=>n+r[k],0)).toBe(all[k]);
  expect(draw(new Survey("near"),"x50-z50")).toEqual({groups:0,sourceHeights:0,footprints:0,roadTriangles:0});
 });
});
