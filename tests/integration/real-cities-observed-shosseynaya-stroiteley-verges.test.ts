import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawShosseynayaStroiteleyVerges as draw,shosseynayaStroiteleyVergeEvidence as e,shosseynayaStroiteleyVergeBounds as b} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/observed-shosseynaya-stroiteley-verges";
describe("Observed traceable Kondratovo verges",()=>{
 it("keeps the original lawn and fence footprints and only one photographed light",()=>{
  expect(e.source.filter(x=>x.tag==="fence_a").map(x=>x.row)).toEqual([217,218,220,226]);
  expect(e.source.filter(x=>x.tag==="vegetation")).toHaveLength(5);
  expect(e.poles.filter(x=>x.type==="lamp")).toHaveLength(1);
  expect(e.poles.filter(x=>x.type==="utility")).toHaveLength(2);
 });
 it("draws every sourced patch, fence and pole exactly once at all three LODs",()=>{
  expect(Object.keys(b)).toHaveLength(6);
  for(const lod of ["near","mid","far"] as const){
   const all=draw(new Survey(lod));expect(all).toEqual({sides:28,tops:95,poles:3,lamps:1});
   const pieces=Object.keys(b).map(k=>draw(new Survey(lod),k));
   for(const k of ["sides","tops","poles","lamps"] as const)expect(pieces.reduce((n,r)=>n+r[k],0)).toEqual(all[k]);
  }
 });
});