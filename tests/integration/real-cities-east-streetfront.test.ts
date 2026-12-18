
import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawEastStreetfront,eastStreetfrontBounds,eastStreetfrontSource} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/river-west-streetfront/index";
import baked from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/river-west-streetfront/streetfront.generated.json";

const owners=(s:Survey)=>s.model().meshes.flatMap(m=>(m.surfaces??[]).map(r=>r.part));
const rendered=(id?:string,lod:"near"|"mid"|"far"="near")=>{
 const survey=new Survey(lod);
 drawEastStreetfront(survey,id);
 return survey;
};
describe("west Mulyanka residential frontage",()=>{
 it("ties six surveyed routes to named map source and keeps all ground in its only game cell",()=>{
  expect(eastStreetfrontSource.geometries.road).toEqual(["19445561"]);
  expect(new Set(eastStreetfrontSource.geometries.walk).size).toBe(5);
  expect(new Set(eastStreetfrontSource.geometries.lawns).size).toBe(93);
  expect(eastStreetfrontSource.metrics.grassAreaM2).toBeGreaterThan(8000);
  for(const [id,p] of Object.entries(baked.cells)){
   const [,x,z]=id.match(/^x(\d+)-z(\d+)$/)??[];
   expect(Object.hasOwn(eastStreetfrontBounds,id)).toBe(true);
   for(const faces of Object.values(p)){
    for(const tri of faces??[]){
     for(const [e,n] of tri){
      expect(e).toBeGreaterThanOrEqual(Number(x)*96000);
      expect(e).toBeLessThanOrEqual((Number(x)+1)*96000);
      expect(n).toBeGreaterThanOrEqual(Number(z)*96000);
      expect(n).toBeLessThanOrEqual((Number(z)+1)*96000);
      expect(n).toBeLessThanOrEqual(1143500);
     }
    }
   }
  }
 });
 it("keeps identified fixtures outside archive carriageways and assigns unique bounds",()=>{
  const all=owners(rendered());
  expect(eastStreetfrontSource.fixtures.filter(f=>f.kind==="lamp")).toHaveLength(4);
  expect(eastStreetfrontSource.fixtures.filter(f=>f.kind==="fence")).toHaveLength(1);
  expect(all.some(n=>n.endsWith(".vergePlant"))).toBe(true);
  for(const fixture of eastStreetfrontSource.fixtures){
   expect(fixture.clearanceM).toBeGreaterThanOrEqual(fixture.kind==="fence"?1:.16);
   expect(all).toContain("kondratovo.expansion.eastStreetfront."+fixture.id);
   expect(owners(rendered(fixture.cell))).toContain("kondratovo.expansion.eastStreetfront."+fixture.id);
   expect(Object.hasOwn(eastStreetfrontBounds,fixture.cell)).toBe(true);
  }
  expect(owners(rendered("x1-z1"))).toEqual([]);
 });
 it("simplifies fence pickets at far level while preserving the photographed footprint",()=>{
  const count=(l:"near"|"mid"|"far")=>rendered("x12-z11",l).model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
  expect(count("near")).toBeGreaterThan(count("mid"));
  expect(count("mid")).toBeGreaterThan(count("far"));
  expect(owners(rendered("x12-z11","far"))).toContain("kondratovo.expansion.eastStreetfront.playCourt");
 });
});
