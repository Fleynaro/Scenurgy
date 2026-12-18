import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthCentralHousing,northCentralHousingCards,northCentralSourceIds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/houses-block-central-extension";
import {drawSouthCentralHousing,southCentralHousingCards,southCentralSourceIds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/houses-block-central-extension";
import {houseFourEast} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/surveyed-houses/four-east";
import {houseFiveSouth} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/five-south";
import {houseTwoOne} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/two-one";

describe("five non-repeated residential shapes in the central extension",()=>{
 it("owns only five never-substituted real archive groups",()=>{
  const owners:readonly string[]=[...northCentralSourceIds,...southCentralSourceIds];
  expect(new Set(owners).size).toBe(5);expect(owners.includes("105887111")).toBe(false);
  expect([...northCentralHousingCards,...southCentralHousingCards].map(c=>c.build({lod:"near"}).facts?.sourceGroup)).toEqual(owners);
  for(const lod of ["near","mid","far"] as const){
   const d=new Survey(lod),a=drawNorthCentralHousing(d),b=drawSouthCentralHousing(d);
   expect(a.centralNorthVolumes+b.centralSouthVolumes).toBe(5);
   expect(d.model().meshes.every(m=>m.positions.every(Number.isFinite))).toBe(true);
  }
 });
 it("renders an open guardrail, not a glazed cube, and preserves panel seams",()=>{
  const tags=houseFourEast.card.build({lod:"near"}).meshes.flatMap(m=>m.surfaces??[]).map(s=>s.part);
  expect(tags.some(t=>t.includes(".openGuard"))).toBe(true);
  expect(tags.some(t=>t.includes(".returns"))).toBe(false);
  expect(houseFiveSouth.card.build({lod:"near"}).meshes.flatMap(m=>m.surfaces??[]).some(s=>s.part.includes(".panelSeam."))).toBe(true);
 });
 it("keeps the archived peak at 15 m and draws the documented higher roof only in Panorama",()=>{
  const a=houseTwoOne.card.build({lod:"near",heightMode:"archive"}),v=houseTwoOne.card.build({lod:"near",heightMode:"panorama"});
  expect(a.facts?.renderedRoofMaxM).toBe(15);
  expect(v.facts?.archiveRoofMaxM).toBe(15);
  expect(v.facts?.renderedRoofMaxM).toBeCloseTo(18.22,2);
  const hasRedWingRoof=(model:ReturnType<typeof houseTwoOne.card.build>)=>model.meshes.flatMap(m=>m.surfaces??[]).some(s=>s.part.includes(".eastRoof."));
  expect(hasRedWingRoof(a)).toBe(false);
  expect(hasRedWingRoof(v)).toBe(true);
 });
});
