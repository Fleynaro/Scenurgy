import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import type {AreaTile} from "../../asset-packs/real-cities/perm/kondratovo/area/types";
import {drawSadovoeEastParking,sadovoeEastParkingSlots as slots,sadovoeEastParkingCell} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/streets/sadovoe-east-parking";
import {sadovoeFrontageParkingSlots as south} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/streets/sadovoe-frontage";
import raw from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/archive-inventory.json";
import streamed from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x-2-z-2.json";
const tile=raw as unknown as AreaTile;
describe("observed eastern unmarked frontage",()=>{
 it("keeps eight virtual observations disjoint from the previous six and off the entrance crossing",()=>{
  expect(slots.filter(o=>o.group==="south-of-entry-path")).toHaveLength(3);expect(slots.filter(o=>o.group==="north-of-entry-path")).toHaveLength(5);
  for(const [i,v]of slots.entries()){expect(v.autoPlace).toBe(false);expect(v.access).toBe("clearance-review");expect(v.source).toHaveLength(2);expect(Math.abs(v.position[2]+180.75)).toBeGreaterThan(2.4);
   for(const w of [...south,...slots.slice(i+1)])expect(Math.hypot(w.position[0]-v.position[0],w.position[2]-v.position[2])).toBeGreaterThan(2.05);}
  expect(slots[7]!.clearanceNote).toContain("walk");});
 it.each(["near","mid","far"] as const)("preserves the graph, coordinates and pedestrian crossing at %s",lod=>{
  const original=JSON.stringify(tile.streets),s=new Survey(lod),n=drawSadovoeEastParking(s,[tile]);expect(n).toBe(8);expect(JSON.stringify(tile.streets)).toBe(original);
  const city=s.model(),ranges=city.meshes.flatMap(m=>m.surfaces!.map(r=>r.part));expect(ranges.some(r=>r.includes("apron"))).toBe(true);
  expect(ranges.every(r=>r.startsWith("sadovoe.eastParking.")&&!/paint|vehicle|entry/i.test(r))).toBe(true);
  for(const m of city.meshes){expect(Array.from(m.positions).every(Number.isFinite)).toBe(true);for(const r of m.surfaces!)if(r.part.includes("kerb"))for(const i of m.indices.slice(r.firstIndex,r.firstIndex+r.indexCount)){const n=m.positions[i*3+2]!;expect(n< -181.9||n> -179.7).toBe(true);}}});
 it("loads once in the correct streaming cell; never in the old southern bay",()=>{const s=new Survey("mid");expect(drawSadovoeEastParking(s,streamed.tiles as unknown as AreaTile[],sadovoeEastParkingCell)).toBe(8);
  expect(drawSadovoeEastParking(new Survey("mid"),[tile],"x-2-z-3")).toBe(0);expect(drawSadovoeEastParking(new Survey("mid"),[{...tile,streets:[]}])).toBe(0);});
});
