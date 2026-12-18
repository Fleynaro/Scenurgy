import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSoutheastHousing,southeastHousingCards,southeastHousingSourceIds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/houses-block-southeast";

describe("confirmed southeastern modules only",()=>{
 it("never substitutes occluded or wrong next-door groups",()=>{
  expect(southeastHousingSourceIds).toEqual(["105869863","105880519"]);
  expect(southeastHousingCards.map(c=>c.build({lod:"near"}).facts?.sourceGroup)).toEqual(southeastHousingSourceIds);
  for(const lod of ["near","mid","far"] as const){
   const survey=new Survey(lod),d=drawSoutheastHousing(survey);
   expect(d.southeastBuildings).toBe(2);
   expect(d.southeastVolumes).toBe(2);
   expect(d.southeastFacadeStations).toBe(5);
   expect(survey.model().meshes.every(m=>m.positions.every(Number.isFinite))).toBe(true);
  }
 });
 it("builds the photographed gable without moving the nominal peak",()=>{
  const [seven]=southeastHousingCards;
  const a=seven!.build({lod:"near",heightMode:"archive"}),p=seven!.build({lod:"near",heightMode:"panorama"});
  expect(a.facts?.renderedRoofMaxM).toBe(12);expect(p.facts?.renderedRoofMaxM).toBe(12);
  expect(a.meshes.some(m=>m.part.includes("fadedZincRoof"))).toBe(false);
  expect(p.meshes.some(m=>m.part.includes("fadedZincRoof"))).toBe(true);
 });
});
