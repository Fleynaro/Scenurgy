import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawKrasavinskayaWest,krasavinskayaWestEvidence as e,krasavinskayaWestBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/krasavinskaya-west-gap";
describe("Krasavinskaya west original coverage gap",()=>{
 it("continues the same 20345640 archive street without republishing its east segment",()=>{
  expect(e.paths).toHaveLength(1);
  expect(e.paths[0]?.id).toBe("20345640");
  expect(e.paths[0]?.original.map(x=>x.index)).toEqual([107,317,154]);
  expect(e.paths[0]?.lengthM).toBeCloseTo(225.285,3);
  expect(e.links.map(x=>[x.b,x.gapM])).toEqual([["8718334",0],["352128",.2269]]);
 });
 it("keeps the existing east mesh cap and partitions all 29 triangles into six owners",()=>{
  const keys=Object.keys(krasavinskayaWestBounds);expect(keys).toHaveLength(6);
  const drawn=new Survey("near");expect(drawKrasavinskayaWest(drawn)).toBe(29);
  expect(keys.reduce((n,k)=>n+drawKrasavinskayaWest(new Survey("far"),k),0)).toBe(29);
  const positions=drawn.model().meshes[0]!.positions;
  for(const [x,z] of e.nativeJoinedCap){
   let nearest=Infinity;
   for(let i=0;i<positions.length;i+=3)nearest=Math.min(nearest,Math.hypot(positions[i]!-x!,positions[i+1]!-.029,positions[i+2]!-z!));
   expect(nearest).toBeLessThan(.0008);
  }
 });
});