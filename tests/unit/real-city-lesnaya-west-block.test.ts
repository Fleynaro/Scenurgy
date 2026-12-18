import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawLesnayaWestBlock as draw,lesnayaWestBlockSource as src,lesnayaWestBlockCells as cells,lesnayaWestBlockHouses as houses} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21488-9901/lesnaya-west-block";
import before from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21488-9901/lesnaya-north-block/source.json";
import poputnaya from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21488-9901/poputnaya-lesnaya/source.json";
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

describe("West block extends Poputnaya and connects 7th and 9th Lesnaya",()=>{
 it("continues both preceding endpoints and joins surveyed vertices without gaps",()=>{
  expect(src.segments.map(p=>p.id)).toEqual(["11852078","16164327","16146576","16146576","20324959"]);
  expect(src.segments[0]!.points[0]).toEqual(before.segments.find(p=>p.id==="11852078")!.points.at(-1));
  expect(src.segments[1]!.points[0]).toEqual(src.segments[0]!.points[0]);
  expect(src.segments[2]!.points[0]).toEqual(before.segments.find(p=>p.id==="16146576")!.points.at(-1));
  expect(src.segments[3]!.points.at(-1)).toEqual(src.segments[4]!.points[0]);
  expect(src.roadLengthM).toBe(733.358);
  expect(src.joinGapsM[0]!).toBeCloseTo(.03967,4);
  const a=src.segments[2]!.points.at(-1)!,b=src.segments[3]!.points[0]!;
  expect(triangles.some(t=>inTriangle(a.map((m,k)=>(m+b[k]!)*500),t))).toBe(true);
 });
 it("keeps all 91 original building owners and fails no existing owner or height",()=>{
  const earlier=new Set([...Object.keys(existing),...([before,poputnaya,raduzhnaya,taezhnaya,kirova,original].flatMap(o=>o.owners.map(r=>r.id)))]);
  expect(src.owners.some(item=>earlier.has(item.id))).toBe(false);
  expect(Object.keys(houses).sort()).toEqual(src.owners.map(o=>o.id).sort());
  expect(src.owners.filter(o=>o.kind==="urban-residential")).toHaveLength(62);
  expect(draw(new Survey("near"))).toEqual({groups:91,sourceHeights:96,footprints:0,roadTriangles:764});
 });
 it("keeps each protected footprint off the estimated road shoulder",()=>{
  expect(src.clearanceM).toBe(.06);expect(src.clearanceChecks.length).toBeGreaterThan(10);
  for(const sample of src.clearanceChecks)expect(triangles.some(t=>inTriangle(sample.prohibitedPoint.map(m=>m*1000),t))).toBe(false);
 });
 it("retains complete building and road coverage across 13 stream cells",()=>{
  const full=draw(new Survey("near")), chunks=cells.map(cid=>draw(new Survey("far"),cid));
  expect(cells).toHaveLength(13);
  for(const k of ["groups","sourceHeights","footprints","roadTriangles"] as const)expect(chunks.reduce((n,r)=>n+r[k],0)).toBe(full[k]);
  expect(draw(new Survey("near"),"x50-z50")).toEqual({groups:0,sourceHeights:0,footprints:0,roadTriangles:0});
 });
});
