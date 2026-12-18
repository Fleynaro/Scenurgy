import {describe,it,expect} from "vitest";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSouthwestMidStreets} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-streets";
import {southwestObservedGround,southwestRoadInk} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-streets/observed-ground";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-streets/surfaces.generated.json";
import ground from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-streets/observed-ground.generated.json";

describe("Panorama-backed Southwest road material",()=>{
 it("selects only the two verified road reaches and retains the original mesh",()=>{
  const text=readFileSync(new URL("../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/southwest-mid-streets/surfaces.generated.json",import.meta.url),"utf8").replace(/\r\n/gu,"\n");
  expect(createHash("sha256").update(text).digest("hex")).toBe(ground.sourceSha256);
  expect(Object.keys(southwestObservedGround).sort()).toEqual(["11855555","3497149"]);
  for(const a of Object.values(southwestObservedGround)){
   expect(a.centerlineCoverageM).toBeGreaterThan(110);expect(a.centerlineCoverageM).toBeLessThan(a.window[1]!-a.window[0]!);
   expect(a.panoramas.length).toBeGreaterThanOrEqual(3);
  }
  let n=0,painted=0;
  for(const [cell,c] of Object.entries(source.cells)){
   const roads="road" in c?c.road:[];
   for(const [i,t] of roads.entries()){
    if(southwestRoadInk(cell,i,t)!=="roadWingTarmac"){
     painted++;
     const moved=t.map(([x,z])=>[x!+.01,z!]);
     expect(southwestRoadInk(cell,i,moved)).toBe("roadWingTarmac");
    }
   }
   for(const faces of Object.values(c))n+=faces.length;
  }
  expect(painted).toBe(Object.values(southwestObservedGround).reduce((a,b)=>a+b.wholeTriangleCount,0));
  for(const lod of ["near","mid","far"] as const){
   const b=new Survey(lod);expect(drawSouthwestMidStreets(b)).toBe(n);
   expect(b.model().meshes.reduce((a,m)=>a+m.indices.length/3,0)).toBe(n);
   expect(b.model().meshes.some(m=>m.part==="realcity.vergeDirtTread")).toBe(true);
   expect(b.model().meshes.some(m=>m.part==="realcity.soil")).toBe(true);
   expect(b.model().meshes.some(m=>m.part==="realcity.roadWingTarmac")).toBe(true);
  }
 });
});
