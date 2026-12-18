import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {type AreaTile} from "../../asset-packs/real-cities/perm/kondratovo/area/types";
import {drawVodCivicStairs as draw,withoutVodCivicFlatFootway as filter,vodCivicStairsSource as source,vodCivicStairsFrame as frame,vodCivicStairsCellBounds as bounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/kamskaya-vodoprovodnaya-civic-stairs";

describe("Survey and photo matched Vodoprovodnaya civic terrace",()=>{
 it("selectively replaces three clipped pieces of one exact source walkway",()=>{
  expect(source.footwayRef).toEqual(["5923237",201]);expect(source.roadRef).toEqual(["2293576",149]);
  expect(source.axis).toEqual([[260.081556,168.586744],[307.410766,206.717488]]);
  expect(frame.length).toBeCloseTo(source.lengthM,5);
  expect(source.cutMaxM).toBeCloseTo(3.068823,5);
  const tile=(key:string):AreaTile=>({key,available:true,sourceCount:3,buildings:[],streets:[
   {id:source.footwayRef[0] as string,kind:"walk",cls:"10_pedestrian",ref:0},
   {id:source.roadRef[0] as string,kind:"road",cls:"8",ref:0},
   {id:source.grassIds[0]!,kind:"green",cls:"lawn",ref:0},
  ]});
  const base=[tile(source.sourceTile),tile("15/21491/9903")];
  expect(Object.keys(bounds).sort()).toEqual(["x2-z1","x2-z2","x3-z1","x3-z2"]);
  const result=filter(base,"x3-z1");
  expect(result[0]!.streets.map(s=>s.id)).toEqual(["2293576","1667465"]);
  expect(result[1]).toBe(base[1]);expect(filter(base,"x4-z1")).toBe(base);
 });
 it("places four steps in each surveyed lawn gap and does not export them into archive overview",()=>{
  expect(source.stairways).toHaveLength(2);
  expect(source.stairways.every(s=>s.grassClearanceM>.09&&s.witnesses.length===2)).toBe(true);
  const n=new Survey("near"),f=new Survey("far"),o=new Survey("far");
  const near=draw(n),far=draw(f);
  expect(near.rails).toBe(20);expect(far.rails).toBe(16);
  expect(draw(o,undefined,true)).toEqual({faces:0,rails:0});
  const ns=n.model().meshes.flatMap(m=>(m.surfaces??[]).map(r=>r.part));
  expect(new Set(ns.filter(p=>/\.stairs[01]\.\d\.tread$/u.test(p))).size).toBe(8);
  expect(ns.some(p=>/car\.|coveredGate|privateRoute/.test(p))).toBe(false);
  const locals=Object.keys(bounds).map(k=>draw(new Survey("near"),k));
  expect(locals.reduce((n,r)=>n+r.rails,0)).toBe(near.rails);
  expect(locals.reduce((n,r)=>n+r.faces,0)).toBe(near.faces);
 });
});