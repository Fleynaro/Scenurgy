import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSadovoeRetailApproach,sadovoeRetailApproachCell as cell,sadovoeRetailApproachEvidence as source,sadovoeRetailApproachGeometry as geometry} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/sadovoe-retail-approach";
import {sadovoeGrayKioskId} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/sadovoe-retail-approach/gray-kiosk";

describe("The separately witnessed public Sadovoe shop approaches",()=>{
 it("ties the five mapped apron and walking lines without changing the existing main sidewalk",()=>{
  expect(Object.keys(geometry.lengthM)).toHaveLength(5);
  expect(geometry.lengthM["10046050"]).toBeGreaterThan(32);
  expect(geometry.lengthM["14594007"]).toBeGreaterThan(28);
  expect(geometry.southRibbonGapM).toEqual(0);
  expect(geometry.existingFrontageGapM).toEqual(0);
  expect(geometry.areasM2.apron).toBeGreaterThan(32);
  expect(geometry.areasM2.dirt).toBeGreaterThan(4);
  expect(source.archive["4164955899"][0]?.source.id).toBe(sadovoeGrayKioskId);
 });
 it("keeps the ground, twelve gray enclosure facets and one cell through all LODs",()=>{
  expect(cell).toBe("x4-z-4");
  const near=new Survey("near"), far=new Survey("far");
  expect(drawSadovoeRetailApproach(near)).toEqual(drawSadovoeRetailApproach(far,cell));
  expect(drawSadovoeRetailApproach(new Survey("near"),cell).kioskFacets).toBe(12);
  expect(drawSadovoeRetailApproach(new Survey("near"),"x4-z-5").walk).toBe(0);
  expect(near.model().meshes.reduce((n,m)=>n+m.indices.length,0)).toBeGreaterThan(far.model().meshes.reduce((n,m)=>n+m.indices.length,0));
 });
});
