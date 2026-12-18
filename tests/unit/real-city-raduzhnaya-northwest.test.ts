import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawRaduzhnayaNorthwest as draw,raduzhnayaNorthwestSource as src,raduzhnayaNorthwestCells as cells,raduzhnayaNorthwestHouses as houses} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21489-9902/raduzhnaya-northwest";
import before from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21489-9902/taezhnaya-raduzhnaya/source.json";
import kirova from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21489-9902/kirova-taezhnaya/source.json";
import original from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/second-dalnyaya-west/source.json";
import existing from "../../asset-packs/real-cities/perm/kondratovo/area/owners.json";
const triangles=Object.values(src.triangles).flat();
const inTriangle=([x,z]:readonly number[],t:number[][])=>{
 const cross=(a:number[],b:number[])=>(b[0]!-a[0]!)*(z!-a[1]!)-(b[1]!-a[1]!)*(x!-a[0]!);
 const signs=t.map((a,i)=>cross(a,t[(i+1)%3]!));
 return signs.every(k=>k>=0)||signs.every(k=>k<=0);
};

describe("West road beyond Raduzhnaya across three archive pages",()=>{
 it("continues the same route to the next mapped junction without moving its vertices",()=>{
  expect(src.segments.map(p=>p.id)).toEqual(["11852078","11852078","11852078"]);
  expect(src.segments[0]!.points[0]).toEqual(before.segments.at(-1)!.points.at(-1));
  expect(src.segments.at(-1)!.points.at(-1)).toEqual([-1187.11033,934.32722]);
  expect(src.junctions.map(j=>j.road)).toEqual(["12000256","3642972","3642954"]);
  expect(src.drawnPages.map(row=>row.slice(0,2))).toEqual([["15/21489/9902",31],["15/21489/9901",18],["15/21488/9901",20]]);
  expect(src.roadLengthM).toBe(511.684);
  expect(src.joinGapsM).toEqual([.03967,.03967]);
 });
 it("triangulates the physical seam without inserting imaginary points in the source line",()=>{
  for(let i=0;i<2;i++){
   const a=src.segments[i]!.points.at(-1)!,b=src.segments[i+1]!.points[0]!;
   const gapMid=a.map((m,k)=>(m+b[k]!)*500);
   expect(triangles.some(t=>inTriangle(gapMid,t))).toBe(true);
  }
 });
 it("draws the only new mapped building and retains full road coverage in stream cells",()=>{
  const existingIds=new Set([...Object.keys(existing),...before.owners.map(o=>o.id),...kirova.owners.map(o=>o.id),...original.owners.map(o=>o.id)]);
  expect(Object.keys(houses)).toEqual(["2048321820"]);
  expect(src.owners[0]!.heights).toEqual([5]);
  expect(src.owners.some(item=>existingIds.has(item.id))).toBe(false);
  const full=draw(new Survey("near")), chunks=cells.map(cid=>draw(new Survey("far"),cid));
  expect(full).toEqual({groups:1,sourceHeights:1,footprints:0,roadTriangles:46});
  expect(cells).toHaveLength(11);
  for(const k of ["groups","sourceHeights","footprints","roadTriangles"] as const)expect(chunks.reduce((n,r)=>n+r[k],0)).toBe(full[k]);
 });
});
