import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNortheastKrasavinskayaNetworkGaps as draw,krasavinskayaNetworkEvidence as source,northeastKrasavinskayaNetworkCellBounds as bounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-krasavinskaya-network-gaps";
describe("source links between the Krasavinskaya packages",()=>{
 it("continues the same signed local road and sidewalk, including their old work-package cuts",()=>{
  expect(source.drive.map(s=>s.src.id)).toEqual(["6514213","6514213"]);
  expect(source.drive.reduce((m,p)=>m+p.lengthM,0)).toBeCloseTo(182.55573);
  expect(source.walk.map(s=>s.src.id)).toEqual(["10008861","10008861"]);
  expect(source.walk.reduce((m,p)=>m+p.lengthM,0)).toBeCloseTo(24.58995);
  expect(source.audit.nativeWalkSeamM).toBeCloseTo(.03966);
  expect(source.audit.footprintOverlapM2).toEqual([0,0]);
 });
 it("draws the eight cell portions once, preserving positive shaded surface area",()=>{
  const keys=Object.keys(bounds);expect(keys).toHaveLength(8);
  const a=new Survey("near");const n=draw(a);
  expect(n).toBeGreaterThan(30);expect(n).toBe(keys.reduce((m,id)=>m+draw(new Survey("near"),id),0));
  expect(draw(new Survey("near"),"x0-z0")).toBe(0);
  expect(source.audit.drawnDriveAreaM2).toBeGreaterThan(760);
  expect(source.audit.drawnWalkAreaM2).toBeGreaterThan(40);
 });
});