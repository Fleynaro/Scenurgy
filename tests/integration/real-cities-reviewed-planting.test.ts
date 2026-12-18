import {describe,expect,it} from "vitest";
import {isGalleryStock} from "@scenurgy/asset-sdk";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawKamaPlanting,flowerBedEvidence,greenContains} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/kama-public-planting";
import {archiveDistrict} from "../../asset-packs/real-cities/perm/kondratovo/area/draw";
import type {AreaTile} from "../../asset-packs/real-cities/perm/kondratovo/area/types";
import inventory from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/archive-inventory.json";
import subset from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x3-z-2.json";
const owner=inventory as unknown as AreaTile,stream=subset.tiles as unknown as AreaTile[];
const feature=owner.streets.find(f=>f.kind==="green"&&f.id===flowerBedEvidence.sourceGreen)!;
const points=feature.polys!;
const build=(lod:"near"|"mid"|"far",source:AreaTile[])=>{const d=new Survey(lod),count=drawKamaPlanting(d,source);return {count,meshes:d.model().meshes};};
describe("Mapped turf and independently observed public low planting",()=>{
 it("pigments only actual archived polygons and never manufactures sampled trees, turf textures, tiles or extra triangles",()=>{
  expect(isGalleryStock("turf")).toBe(true);
  const stage=archiveDistrict([{...owner,buildings:[],streets:[feature]}],new Set(),false);
  expect(stage.meshes).toHaveLength(1);const mesh=stage.meshes[0]!;
  expect(mesh.stock).toBe("turf");expect(mesh.surfaceMap).toBeUndefined();
  expect(mesh.indices.length).toBe(points.reduce((n,p)=>n+p.roof.length,0));expect(mesh.surfaces?.[0]?.part).toContain("3873338");
 });
 it("builds same constrained short street-facing strip in full scene and one real game cell; excludes holes, backs of businesses, and unrecorded terrain",()=>{
  expect(greenContains([[[0,0],[300,0],[300,300],[0,300]],[[100,100],[200,100],[200,200],[100,200]]],1.3,1.3)).toBe(false);
  expect(build("near",[{...owner,streets:[]}]).count).toBe(0);
  const prices:number[]=[];for(const lod of ["near","mid","far"] as const){
   const scene=build(lod,[owner]),tile=build(lod,stream);expect(scene.count).toBeGreaterThan(4);expect(scene.count).toBe(tile.count);
   expect(tile.meshes).toEqual(scene.meshes);prices.push(tile.meshes.reduce((s,m)=>s+m.indices.length/3,0));
   for(const m of scene.meshes)for(let j=0;j<m.positions.length;j+=3){const e=m.positions[j]!,h=m.positions[j+1]!,n=m.positions[j+2]!;
    expect(e).toBeGreaterThan(327);expect(e).toBeLessThan(339);expect(n).toBeGreaterThan(-159);expect(n).toBeLessThan(-155);
    expect(h).toBeLessThan(.95);expect(points.some(p=>greenContains(p.rings,e,n))).toBe(true);}
  }expect(prices[0]!).toBeLessThan(6000);expect(prices[0]!).toBeGreaterThan(prices[1]!);expect(prices[1]!).toBeGreaterThan(prices[2]!);
 });
});