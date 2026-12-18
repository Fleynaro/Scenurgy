import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawWestConnectorVerge as draw,westConnectorVerge as src} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/naberezhnaya-west-link/west-connector-verge";
import {drawNaberezhnayaWestLink,naberezhnayaWestLinkSource} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/naberezhnaya-west-link";
const materials=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces??[]).map(r=>r.part);
const grassCount=(l:"near"|"mid"|"far")=>{const s=new Survey(l);draw(s,"x5-z1");return s.model().meshes.flatMap(m=>m.surfaces??[]).filter(r=>r.part.endsWith(".grass")).reduce((a,r)=>a+r.indexCount/3,0)};
const visible=(l:"near"|"mid"|"far",cell="x5-z1")=>{const s=new Survey(l);draw(s,cell);return materials(s)};
describe("Street-visible grass at the south edge of the Slobodskaya–Naberezhnaya connector",()=>{
 it("binds the confirmed source centerline and leaves the paved road and fence unaltered",()=>{
  expect(src.roadId).toBe(naberezhnayaWestLinkSource.roadId);
  expect(src.archiveLineIndex).toBe(144);expect(src.fenceIndex).toBe(647);
  expect(src.lengthM).toEqual(32);expect(src.asphaltCoverM2).toBe(0);
  expect(src.fenceClearanceM).toBeGreaterThan(.225);expect(src.minimumBuildingClearanceM).toBeGreaterThan(1.0);
  const a=new Survey("near"),b=new Survey("near");
  expect(drawNaberezhnayaWestLink(a,"x5-z1").roadTriangles).toEqual(drawNaberezhnayaWestLink(b,"x5-z1",false,false).roadTriangles);
  expect(materials(b).some(r=>r.startsWith("kondratovo.slobGreen."))).toBe(true);
 });
 it("keeps ground cover on this single game cell and reduces detail at distance",()=>{
  const far=visible("far");
  expect(src.bounds[0]).toBeGreaterThanOrEqual(480);expect(src.bounds[3]).toBeLessThan(192);
  expect(visible("near","x4-z1")).toHaveLength(0);
  expect(grassCount("near")).toBeGreaterThan(30);
  expect(grassCount("mid")).toBeLessThan(grassCount("near"));
  expect(far.some(r=>r.endsWith(".grass"))).toBe(false);
  expect(far).toContain("kondratovo.slobGreen.seenGreenRoadside");
 });
});
