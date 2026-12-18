import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSadovoeRetailForecourt,sadovoeRetailForecourtCells as cells,sadovoeRetailForecourtEvidence as evidence,sadovoeRetailForecourtGeometry as geometry} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/sadovoe-retail-forecourt";

describe("The open Sadovoe retail forecourt",()=>{
 it("continues the real source drive to the open lot, not behind the shops",()=>{
  expect(geometry.driveSourceLengthM).toBeCloseTo(23.817,2);
  expect(geometry.oldDrawnDriveM).toBeCloseTo(1.30,2);
  expect(geometry.approachGapM).toBe(0);
  expect(geometry.retailGapM).toBe(0);
  expect(geometry.curbSourceGapM).toBe(0);
  expect(geometry.uncoveredSourceAxisM).toBe(0);
  expect(evidence.archive["6603839"][0]?.source.id).toBe("6603839");
 });
 it("keeps all authored geometry once through the two existing near cells",()=>{
  const retired=drawSadovoeRetailForecourt(new Survey("near"),"x0-z0");
  expect(retired).toEqual({drive:0,apron:0,patches:0,sections:0});
  const all=drawSadovoeRetailForecourt(new Survey("near"));
  const each=cells.map(id=>drawSadovoeRetailForecourt(new Survey("near"),id));
  for(const k of ["drive","apron","patches","sections"] as const){
   expect(each.reduce((n,r)=>n+r[k],0)).toEqual(all[k]);
   expect(all[k]).toBeGreaterThan(0);
  }
  expect(geometry.areasM2.apron).toBeGreaterThan(100);
  expect(geometry.areasM2.patches).toBeGreaterThan(20);
 });
});
