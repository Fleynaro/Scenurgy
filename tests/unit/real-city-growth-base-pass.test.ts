import evidence from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-slobodskaya/facade-evidence.json";
import {describe,expect,it,vi} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSecondDalnyayaWest as draw1,secondDalnyayaHouses as houses1} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/second-dalnyaya-west";
import {drawKirovaTaezhnaya as draw2,kirovaTaezhnayaHouses as houses2} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21489-9902/kirova-taezhnaya";
import {drawTaezhnayaRaduzhnaya as draw3,taezhnayaRaduzhnayaHouses as houses3} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21489-9902/taezhnaya-raduzhnaya";
import {drawRaduzhnayaNorthwest as draw4,raduzhnayaNorthwestHouses as houses4} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21489-9902/raduzhnaya-northwest";
import {drawPoputnayaLesnaya as draw5,poputnayaLesnayaHouses as houses5} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21488-9901/poputnaya-lesnaya";
import {drawLesnayaNorthBlock as draw6,lesnayaNorthBlockHouses as houses6} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21488-9901/lesnaya-north-block";
import {drawLesnayaWestBlock as draw7,lesnayaWestBlockHouses as houses7} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21488-9901/lesnaya-west-block";
import {drawLesnayaSouthBlock as draw8,lesnayaSouthBlockHouses as houses8} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21488-9901/lesnaya-south-block";
import {drawCentralSlobodskaya as draw9,centralSlobodskayaHouses as houses9} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-slobodskaya";
import {drawSlobodskayaSvetlaya as draw10,slobodskayaSvetlayaHouses as houses10} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/slobodskaya-svetlaya";
import {drawSportivnayaNikolskaya as draw11,sportivnayaNikolskayaHouses as houses11} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/sportivnaya-nikolskaya";

const modules=[
 [draw1,houses1,48],[draw2,houses2,23],[draw3,houses3,19],[draw4,houses4,1],
 [draw5,houses5,8],[draw6,houses6,43],[draw7,houses7,91],[draw8,houses8,66],
 [draw9,houses9,57],[draw10,houses10,21],[draw11,houses11,38],
] as const;
const tris=(s:Survey)=>s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
describe("Basic source housing across all western and southeastern extensions",()=>{
 it("routes each of the 415 unique source owners through its base builder exactly once",()=>{
  const owners=modules.flatMap(([,houses])=>Object.entries(houses));
  expect(owners).toHaveLength(415);
  expect(new Set(owners.map(([id])=>id)).size).toBe(415);
  const spies=owners.map(([,house])=>vi.spyOn(house,"placeBase"));
  try{
   for(const [draw,,count] of modules)expect(draw(new Survey("near")).groups).toBe(count);
   for(const spy of spies)expect(spy).toHaveBeenCalledTimes(1);
  }finally{for(const spy of spies)spy.mockRestore();}
 });
 it("keeps all ranges visible at Near/Mid/Far and only emits caps in overview",()=>{
  for(const [draw,,count] of modules){
   const cap=new Survey("far"),far=new Survey("far"),mid=new Survey("mid"),near=new Survey("near");
   const main=draw(near);
   expect(main.groups).toBe(count);
   expect(draw(mid)).toEqual(main);expect(draw(far)).toEqual(main);
   expect(draw(cap,undefined,true)).toEqual(main);
   expect(tris(cap)).toBeLessThan(tris(far));
   // Roof-only overview never carries openings. Far retains schematic
   // windows but omits entries; opaque-band tessellation need not be monotonic
   // on every batch of small, irregular footprints.
   const openings=(scene:Survey,key:string)=>scene.model().meshes.reduce((total,m)=>
    total+(m.surfaces?.filter(r=>r.part.includes(key)).length??0),0);
   expect(openings(cap,".schematicWindow.")).toBe(0);
   expect(openings(far,".schematicEntrance.")).toBe(0);
   expect(openings(near,".schematicWindow.")).toBeGreaterThan(0);
   expect(tris(far)).toBeLessThanOrEqual(tris(near)*1.10+6);
  }
 });
 it("uses the six matched panorama profiles only in approximate mode",()=>{
  expect(Object.keys(evidence)).toHaveLength(6);
  for(const [id,p] of Object.entries(evidence)){
   const h=houses9[id as keyof typeof houses9];
   const archive=h.place(new Survey("near"),"archive");
   const withEvidence=h.placeBase(new Survey("near"));
   expect(withEvidence.evidence).toBe("coarse-panorama");
   expect(withEvidence.coarseEvidence).toBe(p.basis);
   expect(archive.coarseEvidence).toBeUndefined();
   expect(withEvidence.sourceVolumes).toBe(archive.sourceVolumes);
   expect(withEvidence.maxHeightM).toBe(archive.maxHeightM);
  }
 });
 it("hides every approximate house while retaining the whole public road network",()=>{
  let roads=0;
  for(const [draw,,] of modules){
   const off=new Survey("near"),overviewOff=new Survey("far"),on=new Survey("near");
   const exact=draw(on).roadTriangles,hidden=draw(off,undefined,false,false);
   expect(hidden).toEqual({groups:0,sourceHeights:0,footprints:0,roadTriangles:exact});
   expect(draw(overviewOff,undefined,true,false)).toEqual(hidden);
   expect(tris(off)).toBe(exact);
   expect(tris(overviewOff)).toBe(exact);
   roads+=exact;
  }
  expect(roads).toBeGreaterThan(2400);
 });
});
