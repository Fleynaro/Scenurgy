import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawObservedStroiteley,observedStroiteleySourceIds,observedStroiteleyHouses,observedStroiteleyBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/stroiteley-observed-row";
import {northwestRowHomes,drawNorthwestResidentialRow} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/northwest-residential-row";
describe("Observed Stroiteley apartment row",()=>{
 it("replaces exactly four source groups with four distinct builders and three matched entrances",()=>{
  expect([...observedStroiteleySourceIds]).toEqual(northwestRowHomes.map(b=>b.data.id));
  expect(new Set(observedStroiteleyHouses.map(b=>b.card.id)).size).toBe(4);
  expect(observedStroiteleyHouses.map(b=>b.place(new Survey("near")))).toEqual([0,1,1,1]);
 });
 it("keeps all roof bytes, material batches, and fixed owners across LODs",()=>{
  const counts:number[]=[];
  for(const lod of ["near","mid","far"] as const){
   const source=new Survey(lod),detail=new Survey(lod);
   drawNorthwestResidentialRow(source);expect(drawObservedStroiteley(detail)).toBe(4);
   const get=(s:Survey)=>s.model().meshes.find(m=>m.part==="realcity.roof")!.positions;
   expect([...get(detail)]).toEqual([...get(source)]);
   const sums=detail.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
   expect(Object.keys(observedStroiteleyBounds).reduce((n,c)=>n+drawObservedStroiteley(new Survey(lod),c),0)).toBe(4);
   counts.push(sums);
  }
  expect(counts[0]).toBeGreaterThan(counts[1]!);
  expect(counts[1]).toBeGreaterThan(counts[2]!);
 });
});