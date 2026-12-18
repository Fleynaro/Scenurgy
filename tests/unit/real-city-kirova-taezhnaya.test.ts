import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawKirovaTaezhnaya as draw,kirovaTaezhnayaSource as src,kirovaTaezhnayaCells as cells,kirovaTaezhnayaHouses as houses} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21489-9902/kirova-taezhnaya";
import before from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/second-dalnyaya-west/source.json";
import existing from "../../asset-packs/real-cities/perm/kondratovo/area/owners.json";

describe("West extension from 2nd Dalnyaya through Kirova to Taezhnaya",()=>{
 it("continues at identical source nodes without replacing the old axis",()=>{
  const [a,b]=src.segments;
  expect(a!.points[0]).toEqual(before.roadPoints.at(-1));
  expect(a!.points.at(-1)).toEqual(b!.points[0]);
  expect(b!.points.at(-1)).toEqual([-695.42551,300.43657]);
  expect(src.features).toEqual({12000272:17,20324970:22,11852078:31,7830572:25});
  expect(src.roadLengthM).toBe(372.343);
 });
 it("keeps unique building groups and no nominal height for an unmeasured part",()=>{
  const seen=new Set([...Object.keys(existing),...before.owners.map(o=>o.id)]);
  for(const item of src.owners){expect(seen.has(item.id)).toBe(false);seen.add(item.id);}
  expect(Object.keys(houses).sort()).toEqual(src.owners.map(o=>o.id).sort());
  expect(src.owners.filter(o=>o.kind==="urban-residential")).toHaveLength(17);
  expect(draw(new Survey("near"))).toEqual({groups:23,sourceHeights:25,footprints:1,roadTriangles:76});
 });
 it("preserves complete footprints and road coverage, including in separate game cells",()=>{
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
