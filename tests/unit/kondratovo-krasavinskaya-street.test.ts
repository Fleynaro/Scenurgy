import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {krasavinskayaStreetEvidence as e,krasavinskayaStreetCellBounds,drawKrasavinskayaStreet,insideStreetVerge} from
  "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-krasavinskaya-street";
import {drawNortheastMulyankaCrossing} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-crossing";

describe("Krasavinskaya supported road verges",()=>{
 it("owns one chunk and leaves the original seven crossing stripes separate",()=>{
  expect(Object.keys(krasavinskayaStreetCellBounds)).toEqual(["x11-z13"]);
  expect(drawKrasavinskayaStreet(new Survey("near"),"x11-z14")).toBe(0);
  expect(drawNortheastMulyankaCrossing(new Survey("near"),"x11-z13")).toBe(7);
  expect(drawKrasavinskayaStreet(new Survey("near"),"x11-z13")).toBe(9);
 });
 it("keeps structure footings on their archive turf rather than the road or walk",()=>{
  for(const part of [...e.crossingSigns,...e.masts,...e.bins]){
   const turf=e.verges.find(v=>v.source===part.verge)!;
   expect(insideStreetVerge(turf.ring,part.at),JSON.stringify(part)).toBe(true);
  }
  expect(new Set(e.verges.map(v=>v.source)).size).toBe(3);
 });
 it("reduces geometry by distance inside the declared bounds",()=>{
  const counts=["near","mid","far"].map(lod=>{
   const d=new Survey(lod as "near"|"mid"|"far");drawKrasavinskayaStreet(d);
   const triangles=d.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
   const [x0,z0,x1,z1]=krasavinskayaStreetCellBounds["x11-z13"];
   for(const mesh of d.model().meshes)for(let i=0;i<mesh.positions.length;i+=3){
    expect(mesh.positions[i]!).toBeGreaterThanOrEqual(x0);
    expect(mesh.positions[i]!).toBeLessThanOrEqual(x1);
    expect(mesh.positions[i+2]!).toBeGreaterThanOrEqual(z0);
    expect(mesh.positions[i+2]!).toBeLessThanOrEqual(z1);
   }
   return triangles;
  });
  expect(counts[0]).toBeGreaterThan(counts[1]!);
  expect(counts[1]).toBeGreaterThan(counts[2]!);
  expect(counts[0]).toBeLessThan(2600);
 });
});
