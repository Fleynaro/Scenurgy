import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawTaezhnayaRaduzhnaya as draw,taezhnayaRaduzhnayaSource as src,taezhnayaRaduzhnayaCells as cells,taezhnayaRaduzhnayaHouses as houses} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21489-9902/taezhnaya-raduzhnaya";
import before from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21489-9902/kirova-taezhnaya/source.json";
import original from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/second-dalnyaya-west/source.json";
import existing from "../../asset-packs/real-cities/perm/kondratovo/area/owners.json";

describe("West extension from Taezhnaya to Raduzhnaya",()=>{
 it("continues the same public source axis through six mapped junctions",()=>{
  expect(src.segments).toHaveLength(1);
  expect(src.segments[0]!.id).toBe(before.segments.at(-1)!.id);
  expect(src.segments[0]!.points[0]).toEqual(before.segments.at(-1)!.points.at(-1));
  expect(src.segments[0]!.points.at(-1)).toEqual([-865.89153,536.04463]);
  expect(src.junctions.map(j=>j.road)).toEqual(["7830572","3642970","16164351","20324982","7949848","12000256"]);
  for(const j of src.junctions)expect(src.segments[0]!.points).toContainEqual(j.point);
  expect(src.roadLengthM).toBe(293.286);
 });
 it("keeps all new observed groups independent; no duplicate or guessed heights",()=>{
  const existingIds=new Set([...Object.keys(existing),...before.owners.map(o=>o.id),...original.owners.map(o=>o.id)]);
  for(const item of src.owners){expect(existingIds.has(item.id)).toBe(false);existingIds.add(item.id);}
  expect(Object.keys(houses).sort()).toEqual(src.owners.map(o=>o.id).sort());
  expect(src.owners.filter(o=>o.kind==="urban-residential")).toHaveLength(13);
  expect(draw(new Survey("near"))).toEqual({groups:19,sourceHeights:16,footprints:4,roadTriangles:37});
 });
 it("matches combined and streamed coverage including triangle bounds",()=>{
  const full=draw(new Survey("near")), chunks=cells.map(cid=>draw(new Survey("far"),cid));
  for(const k of ["groups","sourceHeights","footprints","roadTriangles"] as const)expect(chunks.reduce((n,r)=>n+r[k],0)).toBe(full[k]);
  expect(draw(new Survey("near"),"x50-z50")).toEqual({groups:0,sourceHeights:0,footprints:0,roadTriangles:0});
  for(const [key,tris] of Object.entries(src.triangles)){
   const [loX,loZ,hiX,hiZ]=src.bounds[key as keyof typeof src.bounds];
   for(const [x,z] of tris.flat(1)){
    expect(x!/1000).toBeGreaterThanOrEqual(loX!);
    expect(z!/1000).toBeGreaterThanOrEqual(loZ!);
    expect(x!/1000).toBeLessThanOrEqual(hiX!);
    expect(z!/1000).toBeLessThanOrEqual(hiZ!);
   }
  }
 });
});
