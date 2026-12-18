import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSadovoeWestApproach,sadovoeWestApproachCell} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/streets/sadovoe-west";
import data from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/streets/sadovoe-west/surfaces.generated.json";
import raw from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/archive-inventory.json";
import type {AreaTile} from "../../asset-packs/real-cities/perm/kondratovo/area/types";

const tile=raw as unknown as AreaTile;
describe("Kondratovo southwest Sadovoe public bend",()=>{
 it("binds to one gameplay cell and needs both immutable road records",()=>{
  for(const [cell,tileArg] of [["x-3-z-3",tile],["x-2-z-2",tile],[sadovoeWestApproachCell,{...tile,available:false}],
   [sadovoeWestApproachCell,{...tile,streets:tile.streets.filter(f=>f.id!=="11852078")}]] as const){
   const s=new Survey("near");expect(drawSadovoeWestApproach(s,[tileArg],cell).sadovoeWestApronM2).toBe(0);
   expect(s.model().meshes).toHaveLength(0);
  }
  expect(sadovoeWestApproachCell).toBe("x-3-z-2");
 });
 it.each(["near","mid","far"] as const)("preserves the area signatures and derives the same road/footway clip at %s",lod=>{
  const before=JSON.stringify(tile),a=new Survey(lod),b=new Survey(lod);
  const x=drawSadovoeWestApproach(a,[tile]);const y=drawSadovoeWestApproach(b,[tile],sadovoeWestApproachCell);
  expect(x).toStrictEqual(y);expect(a.model()).toStrictEqual(b.model());
  expect(x.sadovoeWestPavedWalkM).toBeCloseTo(31.59,1);expect(x.sadovoeWestRimM).toBeGreaterThan(20);
  expect(x.sadovoeWestNorthCurbM).toBeGreaterThan(15);expect(x.sadovoeWestNorthCurbM).toBeLessThan(19);
  expect(x.sadovoeWestApronM2).toBeCloseTo(1.038,3);
  const tags=a.model().meshes.flatMap(m=>m.surfaces!.map(r=>r.part));
  expect(tags).toContain("sadovoe.west.raisedWalk");
  expect(tags).toContain("sadovoe.west.vergeRimTop");expect(tags).toContain("sadovoe.west.northEdgeTop");
  expect(tags.some(t=>t.includes(".wear"))).toBe(false);
  for(const m of a.model().meshes)for(let i=0;i<m.positions.length;i+=3){
   const [x,y,z]=Array.from(m.positions.subarray(i,i+3));expect(x).toBeGreaterThan(-241);expect(x).toBeLessThan(-203);
   expect(z).toBeGreaterThan(-192);expect(z).toBeLessThan(-143);
   expect(y).toBeGreaterThan(0);expect(y).toBeLessThan(.16);
  }
  expect(JSON.stringify(tile)).toBe(before);
 });
 it("stores small pavement complements that do not enlarge the course through the drive",()=>{
  for(const [key,y] of [["apron",1.038],["wear",6.197]] as const){
   const t=data[key];expect(t.areaM2).toBeCloseTo(y,3);let measure=0;
   for(const p of t.triangles){const [a,b,c]=p;const cross=(b![0]!-a![0]!)*(c![1]!-a![1]!)-(b![1]!-a![1]!)*(c![0]!-a![0]!);measure+=Math.abs(cross)*5e-7;}
   expect(measure).toBeCloseTo(t.areaM2,2);
  }
 });
});
