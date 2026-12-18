import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSadovoeResidentialLandscape,sadovoeResidentialLandscapeCells as owners} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/streets/sadovoe-residential-landscape";
import raw from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/archive-inventory.json";
import cellsW from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x-3-z-2.json";
import cellsE from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x-2-z-2.json";
import type {AreaTile} from "../../asset-packs/real-cities/perm/kondratovo/area/types";

const area=[raw as unknown as AreaTile],west=cellsW.tiles as unknown as AreaTile[],east=cellsE.tiles as unknown as AreaTile[];
const draw=(lod:"near"|"mid"|"far",src:readonly AreaTile[],cell?:string)=>{
 const s=new Survey(lod),counts=drawSadovoeResidentialLandscape(s,src,cell);
 return {counts,meshes:s.model().meshes};
};
describe("Kondratovo southwestern Sadovoe residential panorama landscape",()=>{
 it.each(["near","mid","far"] as const)("gives the same separately owned landscape from the clipped stream and static archive at %s",lod=>{
  const all=draw(lod,area),left=draw(lod,west,owners[0]),right=draw(lod,east,owners[1]);
  expect(left.counts.sadovoeResidentialWestTrees).toBe(2);expect(left.counts.sadovoeResidentialBankFaces).toBe(0);
  expect(right.counts.sadovoeResidentialWestTrees).toBe(0);expect(right.counts.sadovoeResidentialCourtTrees).toBe(2);
  expect(right.counts.sadovoeResidentialBankFaces).toBe(21);
  expect(draw(lod,area,owners[0])).toStrictEqual(left);expect(draw(lod,area,owners[1])).toStrictEqual(right);
  expect(all.counts).toEqual({sadovoeResidentialWestTrees:2,sadovoeResidentialCourtTrees:2,sadovoeResidentialBankFaces:21,
   sadovoeResidentialGrassBlades:left.counts.sadovoeResidentialGrassBlades});
  expect(left.counts.sadovoeResidentialGrassBlades>0).toBe(lod!=="far");
 });
 it("keeps slopes in the public court-area lawn instead of painting a flat or boxed mound",()=>{
  const {meshes}=draw("near",east,owners[1]);
  const m=meshes.find(x=>x.part==="realcity.roadsideTurf")!;
  const y=Array.from(m.positions).filter((_,i)=>i%3===1);
  expect(Math.min(...y)).toBeCloseTo(.006,5);expect(Math.max(...y)).toBeCloseTo(1.58,5);
  expect(new Set(y).size).toBeGreaterThan(8);
  const xz=Array.from(m.positions).filter((_,i)=>i%3!==1);
  for(let i=0;i<xz.length;i+=2){expect(xz[i]).toBeGreaterThan(-188);expect(xz[i]).toBeLessThan(-168);
   expect(xz[i+1]).toBeGreaterThan(-153);expect(xz[i+1]).toBeLessThan(-135);}
  expect(meshes.flatMap(g=>g.surfaces!.map(r=>r.part)).filter(t=>t.includes("bank.stone")).length).toBeGreaterThan(5);
 });
 it("does not duplicate owners in adjacent cells or invent ground from missing source green",()=>{
  const missing=east.map(x=>({...x,streets:x.streets.filter(f=>f.kind!=="green")}));
  expect(draw("near",east,"x-2-z-3").meshes).toHaveLength(0);
  expect(draw("near",missing,owners[1]).meshes).toHaveLength(0);
  const count=(lod:"near"|"mid"|"far")=>draw(lod,area).meshes.reduce((n,m)=>n+m.indices.length/3,0);
  expect(count("far")).toBeLessThan(count("mid"));expect(count("mid")).toBeLessThan(count("near"));expect(count("near")).toBeLessThan(11000);
 });
});
