import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthCentralHallStreet,hallStreetAreas,hallStreetCells,hallStreetLengthM,hallStreetStations}
 from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/north-central-draft/hall-street";
import tile from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/archive-inventory.json";

const sum=(a:ReadonlyArray<{triangles:number}>)=>a.reduce((n,k)=>n+k.triangles,0);
const run=(lod:"near"|"mid"|"far",cell?:string)=>{const s=new Survey(lod),f=drawNorthCentralHallStreet(s,[tile],cell);
 return {f,triangles:s.model().meshes.reduce((n,a)=>n+a.indices.length/3,0),meshes:s.model().meshes};};
describe("Kondratovo hall 1A existing public drive",()=>{
 it("binds to the archived west strip and current court/drive only",()=>{
  expect(hallStreetLengthM).toBe(94.8);
  expect(new Set(hallStreetStations).size).toBe(14);
  expect(tile.streets.some(x=>x.id==="6504970"&&x.cls==="8")).toBe(true);
  expect(hallStreetAreas.southPocket).toBeGreaterThan(45);
  expect(hallStreetAreas.northPocket).toBeGreaterThan(85);
  expect(hallStreetAreas.midPocket).toBeGreaterThan(2);
  expect(hallStreetAreas.playCourt).toBeGreaterThan(95);
  expect(hallStreetAreas.courtMarkings).toBeGreaterThan(.17);
  expect(hallStreetAreas.hallWalk).toBeGreaterThan(145);
  const none=new Survey("near");drawNorthCentralHallStreet(none,[{...tile,available:false}]);expect(none.model().meshes).toHaveLength(0);
 });
 it("keeps all authored triangles, props and LODs identical across four streamed game cells",()=>{
  expect([...hallStreetCells]).toEqual(["x1-z0","x1-z1","x2-z0","x2-z1"]);
  const counts:number[]=[];
  for(const lod of ["near","mid","far"] as const){
   const f=run(lod),cells=[...hallStreetCells].map(k=>run(lod,k));counts.push(f.triangles);
   expect(sum(cells)).toBe(f.triangles);
   for(const tag of ["trees","canopies","seats","dividerPanels","area"] as const)
    expect(cells.reduce((a,b)=>a+b.f[tag],0)).toBeCloseTo(f.f[tag],3);
   expect(f.f.trees).toBe(12);expect(f.f.seats).toBe(2);
   expect(f.f.dividerPanels).toBeGreaterThan(6);
   const p=f.meshes.flatMap(m=>m.surfaces??[]).map(s=>s.part);
   expect(p.some(x=>x.includes("car")||x.includes(".entrance."))).toBe(false);
  }
  expect(counts[0]!).toBeGreaterThan(counts[1]!);expect(counts[1]!).toBeGreaterThan(counts[2]!);
 });
});
