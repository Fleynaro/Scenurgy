import {describe,expect,it} from "vitest";
import {equilibriumTemperatureK,habitableZoneAU,keplerPeriodSeconds,mainSequenceLuminositySolar,wienPeakMetres} from "../../../asset-packs/cosmos/physics";

describe("cosmos physical approximations",()=>{
 it("recovers one Earth year for a solar-mass body at one AU",()=>{
  const year=keplerPeriodSeconds(149_597_870_700,1.98847e30);
  expect(year).toBeGreaterThan(31_500_000);expect(year).toBeLessThan(31_700_000);
 });
 it("scales main-sequence luminosity and habitable zone with stellar luminosity",()=>{
  expect(mainSequenceLuminositySolar(1)).toBe(1);
  expect(habitableZoneAU(4).inner).toBeCloseTo(1.9);
 });
 it("uses temperature in kelvin and computes a blackbody peak",()=>{
  expect(wienPeakMetres(5772)).toBeCloseTo(5.02e-7,8);
  expect(equilibriumTemperatureK(1,149_597_870_700,0.3)).toBeGreaterThan(250);
 });
 it("rejects invalid physical domains",()=>{
  expect(()=>mainSequenceLuminositySolar(0)).toThrow();
  expect(()=>equilibriumTemperatureK(1,0,0.3)).toThrow();
 });
});
