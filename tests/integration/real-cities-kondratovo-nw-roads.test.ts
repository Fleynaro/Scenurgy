import {describe,it,expect} from "vitest";
import {northwestRoadInspectors} from "../../asset-packs/real-cities/perm/kondratovo/stream/roads-nw";
import {archiveDistrict} from "../../asset-packs/real-cities/perm/kondratovo/area/draw";
import type {AreaTile} from "../../asset-packs/real-cities/perm/kondratovo/area/types";
import a from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/archive-inventory.json";
import b from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/archive-inventory.json";
describe("NW standalone street-source inspection",()=>{
 it("individual surfaces match original selected roads byte-for-byte; no new district drawing or changed bends",async()=>{
   expect(Object.keys(northwestRoadInspectors)).toHaveLength(9);
   for(const [id,load] of Object.entries(northwestRoadInspectors)){
     const o=await load();expect(o.alreadyInDistrict).toBe(true);
     const exact=([a,b] as unknown as AreaTile[]).map(t=>({...t,buildings:[],streets:t.streets.filter(s=>s.id===id&&s.kind==="road")}));
     const expected=archiveDistrict(exact,new Set(),false,undefined,false);
     const actual=o.buildSurveyed();expect(actual.meshes.length).toBe(expected.meshes.length);
     for(const [i,m] of expected.meshes.entries()){
       expect(actual.meshes[i]!.indices).toEqual(m.indices);expect(actual.meshes[i]!.positions).toEqual(m.positions);
     }
     expect((await o.card.build({lod:"far"})).facts?.sourceRoad).toBe(id);
   }
 });
});