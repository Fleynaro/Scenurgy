/**
 * Small, explicitly scoped astrophysical helpers for system planning.
 * These are approximations with documented domains, not an N-body integrator.
 */
import {assertCosmosRange} from "./parameters";
export const ASTRONOMICAL_UNIT_M=149_597_870_700;
export const GRAVITATIONAL_CONSTANT=6.67430e-11;
export const SOLAR_MASS_KG=1.98847e30;
export const SOLAR_LUMINOSITY_W=3.828e26;
export const SOLAR_RADIUS_M=6.957e8;
export const SPEED_OF_LIGHT_MS=299_792_458;
export const SOLAR_EFFECTIVE_TEMPERATURE_K=5772;
export const STEFAN_BOLTZMANN=5.670374419e-8;

/** Keplerian orbital period for a low-mass body around a dominant point mass. */
export function keplerPeriodSeconds(semiMajorAxisM:number,centralMassKg:number):number {
  const a=assertCosmosRange("semi-major axis",semiMajorAxisM,1,1e18);
  const mass=assertCosmosRange("central mass",centralMassKg,1e10,1e42);
  return 2*Math.PI*Math.sqrt((a*a*a)/(GRAVITATIONAL_CONSTANT*mass));
}

/** Approximate circular orbital speed; eccentric orbits need a position-dependent vis-viva calculation. */
export function circularOrbitalSpeedMS(semiMajorAxisM:number,centralMassKg:number):number {
  const a=assertCosmosRange("semi-major axis",semiMajorAxisM,1,1e18);
  const mass=assertCosmosRange("central mass",centralMassKg,1e10,1e42);
  return Math.sqrt(GRAVITATIONAL_CONSTANT*mass/a);
}

/** Main-sequence luminosity scaling. Intentionally rejects evolved stars and brown dwarfs. */
export function mainSequenceLuminositySolar(massSolar:number):number {
  const m=assertCosmosRange("main-sequence mass",massSolar,0.08,50);
  // Piecewise empirical mass-luminosity fit; the break avoids applying the
  // high-mass exponent to cool dwarfs where it badly overpredicts luminosity.
  return m<0.43?0.23*Math.pow(m,2.3):m<2?Math.pow(m,4):1.5*Math.pow(m,3.5);
}

/** Blackbody peak wavelength in metres from Wien's displacement law. */
export function wienPeakMetres(temperatureK:number):number {
  return 2.897771955e-3/assertCosmosRange("temperature",temperatureK,2.7,1e7);
}

/** Approximate radiative-equilibrium temperature with zero greenhouse effect and full heat redistribution. */
export function equilibriumTemperatureK(luminositySolar:number,distanceM:number,albedo:number):number {
  const l=assertCosmosRange("luminosity",luminositySolar,1e-12,1e12)*SOLAR_LUMINOSITY_W;
  const d=assertCosmosRange("orbital distance",distanceM,1,1e18);
  const a=assertCosmosRange("Bond albedo",albedo,0,1);
  return Math.pow((l*(1-a))/(16*Math.PI*STEFAN_BOLTZMANN*d*d),0.25);
}

/** Conservative first-order habitable-zone illustration; not an atmospheric habitability verdict. */
export function habitableZoneAU(luminositySolar:number):Readonly<{inner:number;outer:number}> {
  const l=assertCosmosRange("luminosity",luminositySolar,1e-12,1e12);
  const root=Math.sqrt(l);
  return {inner:0.95*root,outer:1.67*root};
}

/** Fluid Roche limit in primary radii; rigid-body limit is different and is not approximated here. */
export function fluidRocheLimit(primaryDensityKgM3:number,satelliteDensityKgM3:number):number {
  const primary=assertCosmosRange("primary density",primaryDensityKgM3,1,1e8);
  const satellite=assertCosmosRange("satellite density",satelliteDensityKgM3,1,1e8);
  return 2.44*Math.pow(primary/satellite,1/3);
}

/** Hill sphere radius for a low-mass satellite orbiting a primary around a star. */
export function hillSphereRadiusM(orbitalDistanceM:number,bodyMassKg:number,centralMassKg:number):number {
  const a=assertCosmosRange("orbital distance",orbitalDistanceM,1,1e18);
  const m=assertCosmosRange("body mass",bodyMassKg,1,1e35);
  const M=assertCosmosRange("central mass",centralMassKg,m,1e42);
  return a*Math.cbrt(m/(3*M));
}

/** Vis-viva speed on an elliptical Kepler orbit at instantaneous radius r. */
export function visVivaSpeedMS(semiMajorAxisM:number,currentRadiusM:number,centralMassKg:number):number {
 const a=assertCosmosRange("semi-major axis",semiMajorAxisM,1,1e18);
 const r=assertCosmosRange("current orbital radius",currentRadiusM,1,2*a);
 const mass=assertCosmosRange("central mass",centralMassKg,1e10,1e42);
 const specific=GRAVITATIONAL_CONSTANT*mass*(2/r-1/a);
 if(specific<0)throw new RangeError("Orbit radius is outside the bound ellipse");
 return Math.sqrt(specific);
}

/** Newtonian surface gravity at a spherical body's reference radius. */
export function surfaceGravityMS2(massKg:number,radiusM:number):number {
 const mass=assertCosmosRange("body mass",massKg,1,1e42),radius=assertCosmosRange("body radius",radiusM,1,1e10);
 return GRAVITATIONAL_CONSTANT*mass/(radius*radius);
}

/** Newtonian escape speed from a spherical body's reference radius. */
export function escapeVelocityMS(massKg:number,radiusM:number):number {
 const mass=assertCosmosRange("body mass",massKg,1,1e42),radius=assertCosmosRange("body radius",radiusM,1,1e10);
 return Math.sqrt(2*GRAVITATIONAL_CONSTANT*mass/radius);
}

/** Schwarzschild radius for a non-rotating, uncharged black hole. */
export function schwarzschildRadiusM(massSolar:number):number {
 const mass=assertCosmosRange("black-hole mass",massSolar,1e-12,1e12)*SOLAR_MASS_KG;
 return 2*GRAVITATIONAL_CONSTANT*mass/(SPEED_OF_LIGHT_MS*SPEED_OF_LIGHT_MS);
}

/** Stefan-Boltzmann luminosity ratio for a spherical photosphere. */
export function blackbodyLuminositySolar(radiusSolar:number,temperatureK:number):number {
 const radius=assertCosmosRange("stellar radius",radiusSolar,0.001,1e5);
 const temperature=assertCosmosRange("effective temperature",temperatureK,2.7,1e7);
 return radius*radius*Math.pow(temperature/SOLAR_EFFECTIVE_TEMPERATURE_K,4);
}
