import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawKamskayaSouthGap,kamskayaSouthGapEvidence as v} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/kamskaya-south-gap";
import {drawNorthwestPublicBranches,northwestPublicBranchesBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-public-branches";
import {northwestHousing,northwestHousingCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
import archive from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/archive-inventory.json";
const area=(a:number[],b:number[],c:number[])=>((b[0]!-a[0]!)*(c[1]!-a[1]!)-(b[1]!-a[1]!)*(c[0]!-a[0]!))/2;
describe("missing native southern Kamskaya artery",()=>{
 it("continues the observed axis only to the independently existing district coverage",()=>{
  expect(v.paths.map(p=>[p.tile,p.row,p.id,p.lengthM])).toEqual([["15/21490/9902",165,"13565979",368.117]]);
  expect(v.paths[0]!.axis[0]).toEqual(v.connections.seamSouth);
  const old=archive.streets.find(s=>s.id==="13565979"&&s.kind==="road");
  expect(old?.lines?.[0]?.[0]?.map(n=>n/100)).toEqual(v.connections.oldDistrictStart);
  expect(v.paths[0]!.axis.at(-1)).toEqual([230.879,244.05]);
  expect(v.connections.seamGapM).toBeCloseTo(.039671,6);
  expect(v.connections.districtProjectionM).toBeLessThan(.001);
  expect(v.connections.endWidthM).toBe(7.4);
  expect(v.connections.existingPavementOverlapM2).toBeCloseTo(20.755,3);
  expect(new Set(v.observations.stations).size).toBe(4);
 });
 it("keeps its six actual played cells and matches the older section at the road's physical height",()=>{
  expect(Object.keys(v.cells)).toHaveLength(6);
  const ts=Object.values(v.cells).flat();
  expect(ts).toHaveLength(38);
  expect(ts.reduce((s,[a,b,c])=>s+Math.abs(area(a!,b!,c!)),0)).toBeCloseTo(v.roadAreaM2,1);
  for(const lod of ["near","mid","far"] as const)for(const [cell,tris] of Object.entries(v.cells)){
   const s=new Survey(lod),direct=new Survey(lod);
   drawNorthwestPublicBranches(s,cell);
   expect(northwestPublicBranchesBounds[cell]).toBeDefined();
   expect(drawKamskayaSouthGap(direct,cell)).toBe(tris.length);
   expect(s.model().meshes.flatMap(m=>m.surfaces??[]).filter(q=>q.part.includes("south-public-gap")).map(q=>q.part)).toEqual(["kondratovo.kamskaya.south-public-gap."+cell]);
   const ys=direct.model().meshes.flatMap(m=>Array.from(m.positions).filter((_,i)=>i%3===1));
   expect(Math.min(...ys)).toBeGreaterThanOrEqual(.025-.00001);
   expect(Math.max(...ys)).toBeLessThanOrEqual(.027+.00001);
   if(cell==="x2-z2")expect(Math.min(...ys)).toBeCloseTo(.025,5);
  }
 });
 it("streams four measured whole owners without replacing a legacy building",()=>{
  expect(Object.keys(v.groups)).toEqual(["105885972","4335168960","5650956557","6064055209"]);
  for(const [id,g] of Object.entries(v.groups)){
   expect(archive.buildings.some(q=>q.id===id)).toBe(false);
   expect(northwestHousing[id]).toEqual(g);
   expect(northwestHousingCards.filter(v=>v.id.endsWith(id))).toHaveLength(1);
   expect(g.plans).toHaveLength(0);
  }
 });
});
