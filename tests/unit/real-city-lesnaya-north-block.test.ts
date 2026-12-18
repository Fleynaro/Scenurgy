import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawLesnayaNorthBlock as draw,lesnayaNorthBlockSource as src,lesnayaNorthBlockCells as cells,lesnayaNorthBlockHouses as houses} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21488-9901/lesnaya-north-block";
import before from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21488-9901/poputnaya-lesnaya/source.json";
import raduzhnaya from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21489-9902/raduzhnaya-northwest/source.json";
import taezhnaya from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21489-9902/taezhnaya-raduzhnaya/source.json";
import kirova from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21489-9902/kirova-taezhnaya/source.json";
import original from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/second-dalnyaya-west/source.json";
import existing from "../../asset-packs/real-cities/perm/kondratovo/area/owners.json";
const triangles=Object.values(src.triangles).flat();
const inTriangle=([x,z]:readonly number[],t:number[][])=>{
 const cross=(a:number[],b:number[])=>(b[0]!-a[0]!)*(z!-a[1]!)-(b[1]!-a[1]!)*(x!-a[0]!);
 const signs=t.map((a,i)=>cross(a,t[(i+1)%3]!));
 const eps=t.map((a,i)=>Math.hypot(a[0]!-t[(i+1)%3]![0]!,a[1]!-t[(i+1)%3]![1]!));
 return signs.every((k,i)=>k>=-eps[i]!)||signs.every((k,i)=>k<=eps[i]!);
};

describe("10th Lesnaya connects to the Poputnaya north block and two mapped branches",()=>{
 it("continues the preceding 10th Lesnaya section and uses only actual road nodes",()=>{
  expect(src.segments.map(p=>p.id)).toEqual(["11982577","11982577","11852078","16146576","11982578","3642947"]);
  expect(src.segments[0]!.points[0]).toEqual(before.segments.at(-1)!.points.at(-1));
  expect(src.segments[1]!.points.at(-1)).toEqual(src.segments[2]!.points[0]);
  expect(src.segments[2]!.points.at(-1)).toEqual([-1672.65432,1464.02418]);
  expect(src.segments[3]!.points.at(-1)).toEqual(src.segments[4]!.points[0]);
  expect(src.roadLengthM).toBe(599.555);
  expect(src.joinGapsM).toEqual([.03966]);
  const endpoints=src.junctions.map(j=>j.point);
  for(const node of endpoints)expect(triangles.some(t=>inTriangle(node.map(m=>m*1000),t))).toBe(true);
  const a=src.segments[0]!.points.at(-1)!,b=src.segments[1]!.points[0]!;
  expect(triangles.some(t=>inTriangle(a.map((m,k)=>(m+b[k]!)*500),t))).toBe(true);
 });
 it("preserves complete source building groups and each measured height without reusing owners",()=>{
  const earlier=new Set([...Object.keys(existing),...([before,raduzhnaya,taezhnaya,kirova,original].flatMap(o=>o.owners.map(r=>r.id)))]);
  expect(src.owners.some(item=>earlier.has(item.id))).toBe(false);
  expect(Object.keys(houses).sort()).toEqual(src.owners.map(o=>o.id).sort());
  expect(src.owners.filter(o=>o.kind==="urban-residential")).toHaveLength(32);
  expect(draw(new Survey("near"))).toMatchObject({groups:43,sourceHeights:54,footprints:0});
 });
 it("keeps the original building footprints outside the estimated shoulder",()=>{
  expect(src.clearanceM).toBe(.06);expect(src.clearanceChecks.length).toBeGreaterThan(6);
  for(const sample of src.clearanceChecks)expect(triangles.some(t=>inTriangle(sample.prohibitedPoint.map(m=>m*1000),t))).toBe(false);
 });
 it("retains complete building and road coverage in the nine game cells",()=>{
  const full=draw(new Survey("near")), chunks=cells.map(cid=>draw(new Survey("far"),cid));
  expect(cells).toHaveLength(9);
  for(const k of ["groups","sourceHeights","footprints","roadTriangles"] as const)expect(chunks.reduce((n,r)=>n+r[k],0)).toBe(full[k]);
  expect(draw(new Survey("near"),"x50-z50")).toEqual({groups:0,sourceHeights:0,footprints:0,roadTriangles:0});
 });
});
