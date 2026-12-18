import { describe, expect, it } from "vitest";
import { Survey } from "../../asset-packs/real-cities/construction/observed-model";
import {
 drawEastHousing,eastHousingCards,eastHousingSourceIds
} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/houses-block-east";

const tri=(m:ReturnType<Survey["model"]>)=>m.meshes.reduce((n,d)=>n+d.indices.length/3,0);
const roofs=(m:ReturnType<Survey["model"]>)=>m.meshes.flatMap(x=>x.surfaces?.filter(s=>s.part.endsWith(".roof")).map(s=>s.part)??[]);

describe("southeast Kondratovo surveyed residential assets",()=>{
 it("admits precisely four independent owner IDs, each with independently recorded archive and display heights",async()=>{
  expect(eastHousingSourceIds).toEqual(["105867642","105898418","105904287","105875239"]);
  const models=await Promise.all(eastHousingCards.map(b=>b.build({lod:"near"})));
  expect(new Set(eastHousingCards.map(b=>b.id)).size).toBe(4);
  for(const [i,m] of models.entries()) {
   expect(m.facts?.sourceGroup).toBe(eastHousingSourceIds[i]);
   expect(m.facts?.sourceOwner).toBe("15/21491/9903");
   expect(m.facts?.archiveRoofMaxM).toBe(15);
   expect(m.facts?.renderedRoofMaxM).toBe(i===1?19.3:15);
   expect(m.facts?.facadeObservations).toBe(i===0?10:3);
   expect(roofs(m).length).toBeGreaterThan(0);
  }
 });
 it("keeps each complete archive shell and attached entry in all active LODs",()=>{
  const bag=["near","mid","far"] as const;
  const scenes=bag.map(lod=>{const d=new Survey(lod);return {facts:drawEastHousing(d),model:d.model()};});
  expect(new Set(scenes.map(s=>s.facts.eastVolumes)).size).toBe(1);
  expect(scenes.every(s=>s.facts.eastBuildings===4&&s.facts.eastFacadeStations===19)).toBeTruthy();
  expect(new Set(scenes.map(s=>s.facts.eastResidentialDoors)).size).toBe(1);
  expect(scenes[0]!.facts.eastResidentialDoors).toBeGreaterThan(1);
  expect(tri(scenes[0]!.model)).toBeGreaterThan(tri(scenes[1]!.model));
  expect(tri(scenes[1]!.model)).toBeGreaterThan(tri(scenes[2]!.model));
  expect(tri(scenes[2]!.model)).toBeLessThan(6500);
  const keys=scenes.map(s=>roofs(s.model));
  expect(keys[0]).toEqual(keys[1]);expect(keys[0]).toEqual(keys[2]);
 });
});
