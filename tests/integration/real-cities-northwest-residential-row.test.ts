import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthwestResidentialRow,northwestRowHomes,northwestRowBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/northwest-residential-row/index";
describe("original northern Kondratovo apartment row",()=>{
 it("preserves four owners, nine original parts and one native page seam",()=>{
 expect(new Set(northwestRowHomes.map(h=>h.data.id)).size).toBe(4);
 expect(new Set(northwestRowHomes.flatMap(h=>h.data.sources.map(p=>p.part))).size).toBe(9);
 expect(northwestRowHomes.flatMap(h=>h.data.sources).length).toBe(10);
 expect(northwestRowHomes.flatMap(h=>h.data.tops.map(t=>t[0]))).toContain(51);
 expect(northwestRowHomes[3]!.data.stitchAreaM2).toBeCloseTo(.1023,4);
 });
 it("draws the exact same triangle count full and once across streamed owners at each LOD",()=>{
 for(const level of ["near","mid","far"] as const){
 const all=new Survey(level);expect(drawNorthwestResidentialRow(all)).toBe(4);
 const count=(d:Survey)=>d.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
 let slices=0,homes=0;for(const cell of Object.keys(northwestRowBounds)){const s=new Survey(level);homes+=drawNorthwestResidentialRow(s,cell);slices+=count(s);}
 expect(homes).toBe(4);expect(slices).toBe(count(all));expect(slices).toBe(427);
 }});
});

