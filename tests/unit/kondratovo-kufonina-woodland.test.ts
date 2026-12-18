import {describe,expect,it} from "vitest";
import {measure} from "../../apps/client/gallery/catalog";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawKufoninaWoodland,kufoninaWoodlandBounds,kufoninaWoodlandMetrics,kufoninaWoodlandSource} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/northeast-kufonina-woodland-walk";
import {eastResidentialSource} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/northeast-mulyanka-east-residential";
import {drawNortheastMulyankaOuter,mulyankaOuterCellBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer";

describe("Kufonina western woodland",()=>{
 it("continues the mapped pedestrian alignment from the same existing street node",()=>{
  const {route,nativeStreetContact}=kufoninaWoodlandSource;
  expect(route["5353623"].axis).toHaveLength(29);
  expect(route["5353623"].axis[0]).toEqual(nativeStreetContact);
  expect(eastResidentialSource.route["6507644"].axis[0]).toEqual(nativeStreetContact);
  expect(kufoninaWoodlandMetrics.routes).toContain("1138055");
  expect(kufoninaWoodlandMetrics.routes).toContain("9504541");
  expect(kufoninaWoodlandMetrics.routeM).toBeGreaterThan(300);
  expect(kufoninaWoodlandMetrics.mappedVegetationM2).toBeGreaterThan(4000);
  expect(kufoninaWoodlandMetrics.overlapM2).toBe(0);
 });
 it("streams both sides of the actual 96m edges without the archive-house toggle",()=>{
  for(const [k,b] of Object.entries(kufoninaWoodlandBounds)){
   const box=mulyankaOuterCellBounds[k]!;
   expect(box[0]).toBeLessThanOrEqual(b[0]!);
   expect(box[1]).toBeLessThanOrEqual(b[1]!);
   expect(box[2]).toBeGreaterThanOrEqual(b[2]!);
   expect(box[3]).toBeGreaterThanOrEqual(b[3]!);
   const s=new Survey("near");drawNortheastMulyankaOuter(s,k,false);
   const tags=s.model({}).meshes.flatMap(m=>m.surfaces??[]).map(r=>r.part);
   expect(tags.some(t=>t.includes(".kufoninaWestWoodland."))).toBe(true);
  }
  const metrics=(["near","mid","far"] as const).map(lod=>{
   const s=new Survey(lod);drawKufoninaWoodland(s);return measure(s.model({})).triangles;
  });
  expect(metrics[0]).toBeGreaterThan(metrics[2]!);
  expect(metrics[0]).toBeLessThan(4000);
  console.info("Kufonina source woodland triangles",metrics);
 });
});
