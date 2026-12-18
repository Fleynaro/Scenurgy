import {expect,it} from "vitest";
import {readFileSync} from "node:fs";
import type {GalleryModel} from "@scenurgy/asset-sdk";
import {areaTiles} from "../../asset-packs/real-cities/perm/kondratovo/area/catalog.generated";
import {archiveDistrict} from "../../asset-packs/real-cities/perm/kondratovo/area/draw";
import type {AreaTile} from "../../asset-packs/real-cities/perm/kondratovo/area/types";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSouthCrossings,southCrossingAxisIds,southCrossingEvidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/south-pedestrian-crossings";

const ranges=(m:GalleryModel)=>new Set(m.meshes.flatMap(x=>(x.surfaces??[]).map(r=>r.part)));
it("replaces only the observed schematic crossing axes and keeps the rest of the authored street network intact",()=>{
 const before=ranges(archiveDistrict(areaTiles,new Set(),false,undefined,false,true));
 const after=ranges(archiveDistrict(areaTiles,new Set(),false,undefined,false,true,southCrossingAxisIds));
 const removed=[...before].filter(k=>!after.has(k));
 expect(removed.length).toBe(southCrossingAxisIds.size);
 expect(new Set(removed.map(k=>/\.f(\d+)\.crossing\./.exec(k)?.[1]))).toEqual(southCrossingAxisIds);
 expect([...after].some(k=>k.includes(".f9072552.crossing."))).toBe(true);
 expect([...after].every(k=>before.has(k))).toBe(true);
});
it("removes split source-axis fragments in the non-owning game cell without duplicating the observed paint",()=>{
 for(const [id,owner,neighbour] of [["4939183","x4-z-2","x4-z-3"],["13248060","x3-z-2","x4-z-2"]] as const){
  for(const key of [owner,neighbour]){
   const {tiles}=JSON.parse(readFileSync("asset-packs/real-cities/perm/kondratovo/stream-data/cells/"+key+".json","utf8")) as {tiles:AreaTile[]};
   const marker=".f"+id+".crossing.";
   const raw=ranges(archiveDistrict(tiles,new Set(),false,undefined,false,true));
   expect([...raw].some(p=>p.includes(marker))).toBe(true);
   expect([...ranges(archiveDistrict(tiles,new Set(),false,undefined,false,true,southCrossingAxisIds))].some(p=>p.includes(marker))).toBe(false);
   const dressed=new Survey("near");drawSouthCrossings(dressed,tiles,key);
   expect([...ranges(dressed.model())].some(p=>p.includes("sadovoe.cross"+id+".zebra."))).toBe(key===owner);
  }
 }
});
it("keeps each observed paint, kerb and pole in exactly one game cell, with the same geometry as full mode",()=>{
 for(const sample of southCrossingEvidence){
  const json=JSON.parse(readFileSync("asset-packs/real-cities/perm/kondratovo/stream-data/cells/"+sample.gameCell+".json","utf8")) as {tiles:AreaTile[]};
  const full=new Survey("near"),cell=new Survey("near");
  const a=drawSouthCrossings(full,areaTiles,sample.gameCell),b=drawSouthCrossings(cell,json.tiles,sample.gameCell);
  expect(b).toEqual(a);expect(b.southCrossings).toBeGreaterThan(0);
  expect(cell.model().meshes).toEqual(full.model().meshes);
 }
});
