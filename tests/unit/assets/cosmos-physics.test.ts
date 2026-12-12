import {describe,expect,it} from "vitest";
import {blackbodyLuminositySolar,equilibriumTemperatureK,escapeVelocityMS,habitableZoneAU,keplerPeriodSeconds,mainSequenceLuminositySolar,schwarzschildRadiusM,surfaceGravityMS2,visVivaSpeedMS,wienPeakMetres} from "../../../asset-packs/cosmos/physics";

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
 it("computes familiar planetary and compact-object scales",()=>{
  const earthGravity=surfaceGravityMS2(5.9722e24,6.371e6);
  expect(earthGravity).toBeGreaterThan(9.7);expect(earthGravity).toBeLessThan(9.9);
  expect(escapeVelocityMS(5.9722e24,6.371e6)).toBeGreaterThan(11_000);
  expect(schwarzschildRadiusM(1)).toBeGreaterThan(2_900);
  expect(schwarzschildRadiusM(1)).toBeLessThan(3_000);
  expect(blackbodyLuminositySolar(1,5772)).toBeCloseTo(1,5);
 });
 it("uses vis-viva speed at periapsis and apoapsis",()=>{
  const mu=1.32712440018e20,a=149_597_870_700,e=0.2;
  const peri=visVivaSpeedMS(a,a*(1-e),mu/6.67430e-11);
  const apo=visVivaSpeedMS(a,a*(1+e),mu/6.67430e-11);
  expect(peri).toBeGreaterThan(apo);
 });
 it("rejects invalid physical domains",()=>{
  expect(()=>mainSequenceLuminositySolar(0)).toThrow();
  expect(()=>equilibriumTemperatureK(1,0,0.3)).toThrow();
 });
});
