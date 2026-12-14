/**
 * Astronomical builder parameter contracts.
 * Physical measurements use SI units unless the field suffix says otherwise;
 * normalized appearance controls are dimensionless and must not alter physics.
 */
export type CosmosScalarRange = Readonly<{min:number;max:number;step:number;unit:string}>;
export const physicalRanges = {
  planetRadiusM:{min:1_000,max:100_000_000,step:1,unit:"m"},
  gravityMS2:{min:0.01,max:100,step:0.01,unit:"m/s²"},
  periodS:{min:60,max:10_000_000_000_000,step:1,unit:"s"},
  temperatureK:{min:2.7,max:10_000,step:0.1,unit:"K"},
  stellarMassSolar:{min:0.08,max:150,step:0.001,unit:"M☉"},
  stellarRadiusSolar:{min:0.01,max:2_000,step:0.001,unit:"R☉"},
  luminositySolar:{min:0.000001,max:1_000_000_000,step:0.000001,unit:"L☉"}
} as const satisfies Record<string,CosmosScalarRange>;

export interface PlanetParameters {
  readonly radiusM:number; readonly massKg:number; readonly meanDensityKgM3:number; readonly gravityMS2:number;
  readonly escapeVelocityMS:number; readonly rotationPeriodS:number; readonly orbitalPeriodS:number;
  readonly semiMajorAxisM:number; readonly orbitalEccentricity:number; readonly orbitalInclinationDeg:number;
  readonly axialTiltDeg:number; readonly precessionPeriodS:number; readonly ageGyr:number;
  readonly internalHeatFluxWM2:number; readonly geothermalActivity:number; readonly magneticFieldMicroT:number;
  readonly magnetosphereExtent:number; readonly bondAlbedo:number; readonly equilibriumTemperatureK:number;
  readonly greenhouseStrength:number; readonly seasonalContrast:number;
  readonly class:"terrestrial"|"ocean"|"desert"|"ice"|"lava"|"gas-giant"|"ice-giant"|"dwarf"|"rogue";
  readonly atmosphere:"none"|"trace"|"thin"|"earthlike"|"dense"|"supercritical";
  readonly atmospherePressureBar:number; readonly atmosphereScaleHeightM:number; readonly atmosphereMeanMolecularMass:number;
  readonly nitrogenFraction:number; readonly oxygenFraction:number; readonly carbonDioxideFraction:number;
  readonly methaneFraction:number; readonly hydrogenFraction:number; readonly heliumFraction:number;
  readonly waterVapourFraction:number; readonly atmosphericHaze:number; readonly auroralOval:number;
  readonly cloudCoverage:number; readonly cloudAltitude:number; readonly cloudOpacity:number;
  readonly cloudLayerCount:number; readonly cloudBandContrast:number; readonly stormCoverage:number;
  readonly stormIntensity:number; readonly windSpeedMS:number; readonly jetStreamStrength:number;
  readonly oceanCoverage:"dry"|"polar-seas"|"archipelagos"|"continents"|"global-ocean";
  readonly oceanLevel:number; readonly oceanDepth:number; readonly oceanSalinity:number; readonly oceanTurbidity:number;
  readonly waveHeight:number; readonly seaIceThicknessM:number; readonly iceCoverage:number;
  readonly polarCapCoverage:number; readonly cryovolcanism:number;
  readonly tectonics:"inactive"|"stagnant-lid"|"episodic"|"mobile-lid";
  readonly continentality:number; readonly mountainAmplitude:number; readonly mountainFrequency:number;
  readonly craterDensity:number; readonly craterAge:number; readonly volcanism:number; readonly canyonDensity:number;
  readonly roughness:number; readonly biomeDiversity:number; readonly vegetationCoverage:number;
  readonly auroraIntensity:number; readonly ringPresence:number; readonly ringInnerRadius:number;
  readonly ringOuterRadius:number; readonly ringThickness:number; readonly ringOpacity:number; readonly ringBanding:number;
  readonly moonCount:number; readonly ringShepherdCount:number; readonly ringArcCount:number;
  readonly ringInclinationDeg:number; readonly ringParticleSizeM:number; readonly ringComposition:number;
  readonly surfaceWaterActivity:number; readonly soilMoisture:number; readonly biomeLatitudeBias:number;
  readonly seed:number;
}
export interface AsteroidParameters {
  readonly radiusM:number; readonly elongationX:number; readonly elongationY:number; readonly elongationZ:number;
  readonly topology:"monolith"|"rubble-pile"|"contact-binary"|"bilobed"|"fragment";
  readonly binarySeparation:number; readonly neckRadius:number; readonly irregularity:number;
  readonly craterDensity:number; readonly craterDepth:number; readonly craterSizeRange:number;
  readonly ridgeStrength:number; readonly boulderDensity:number; readonly boulderSizeMinM:number; readonly boulderSizeMaxM:number;
  readonly regolithDepth:number; readonly metallicity:number; readonly iceFraction:number; readonly porosity:number;
  readonly albedo:number; readonly rotationPeriodS:number; readonly tumble:number; readonly seed:number;
}
export interface StarParameters {
  readonly spectralClass:"O"|"B"|"A"|"F"|"G"|"K"|"M"|"L"|"T"|"Y";
  readonly massSolar:number; readonly radiusSolar:number; readonly luminositySolar:number; readonly effectiveTemperatureK:number;
  readonly ageGyr:number; readonly metallicity:number; readonly rotationPeriodS:number; readonly inclinationDeg:number;
  readonly variability:"quiet"|"rotating-spots"|"pulsating"|"eclipsing"|"flare-active"|"eruptive";
  readonly spotCoverage:number; readonly spotTemperatureRatio:number; readonly flareActivity:number;
  readonly flareEnergyJ:number; readonly prominenceDensity:number; readonly prominenceHeight:number;
  readonly stellarWindMS:number; readonly massLossRateKgS:number; readonly magneticFieldGauss:number;
  readonly coronaExtent:number; readonly coronaBrightness:number; readonly granulationScale:number;
  readonly magneticComplexity:number; readonly seed:number;
}
export interface GalaxyParameters {
  readonly morphology:"spiral"|"barred-spiral"|"elliptical"|"lenticular"|"irregular"|"ring"|"dwarf";
  readonly radiusLy:number; readonly thicknessLy:number; readonly stellarPopulation:number;
  readonly stellarMassSolar:number; readonly darkMatterMassSolar:number; readonly centralBlackHoleMassSolar:number;
  readonly ageGyr:number; readonly meanMetallicity:number; readonly starFormationRateSolarYear:number;
  readonly satelliteGalaxyCount:number; readonly globularClusterMass:number;
  readonly armCount:number; readonly armTightness:number; readonly armWidth:number; readonly barLength:number;
  readonly bulgeScale:number; readonly haloExtent:number; readonly dustLaneDensity:number; readonly nebulaDensity:number;
  readonly starClusterDensity:number; readonly globularClusterCount:number; readonly asymmetry:number;
  readonly inclinationDeg:number; readonly seed:number;
}
export interface CometParameters {
 readonly nucleusRadiusM:number; readonly nucleusElongation:number; readonly nucleusPorosity:number;
 readonly waterIceFraction:number; readonly carbonDioxideIceFraction:number; readonly carbonMonoxideIceFraction:number;
 readonly methaneIceFraction:number; readonly ammoniaIceFraction:number; readonly dustFraction:number; readonly activeFraction:number;
 readonly rotationPeriodS:number; readonly spinAxisTiltDeg:number; readonly jetCount:number; readonly jetCollimation:number;
 readonly comaRadiusM:number; readonly comaDensity:number; readonly tailLengthM:number; readonly ionTailStrength:number;
 readonly dustTailStrength:number; readonly seed:number;
}
export interface NebulaParameters {
 readonly morphology:"emission"|"reflection"|"dark"|"planetary"|"supernova-remnant"|"star-forming";
 readonly radiusLy:number; readonly thicknessLy:number; readonly filamentDensity:number; readonly clumpiness:number;
 readonly turbulence:number; readonly dustOpacity:number; readonly ionization:number; readonly hydrogenAlpha:number;
 readonly oxygenIII:number; readonly sulphurII:number; readonly temperatureK:number; readonly expansionSpeedKMS:number;
 readonly centralSourceCount:number; readonly starFormationActivity:number; readonly seed:number;
}
export interface BlackHoleParameters {
 readonly massSolar:number; readonly spin:number; readonly charge:number; readonly accretionRateSolarYear:number;
 readonly diskInnerRadiusRg:number; readonly diskOuterRadiusRg:number; readonly diskThickness:number;
 readonly diskTemperatureK:number; readonly diskTurbulence:number; readonly jetPower:number;
 readonly jetOpeningAngleDeg:number; readonly lensingStrength:number; readonly coronaTemperatureK:number; readonly seed:number;
}
export interface StarSystemParameters {
 readonly hierarchy:"single"|"binary"|"trinary"|"multiple"; readonly stellarMassesSolar:readonly number[];
 readonly semiMajorAxesAU:readonly number[]; readonly eccentricities:readonly number[]; readonly inclinationsDeg:readonly number[];
 readonly mutualInclinationsDeg:readonly number[]; readonly orbitalPhasesDeg:readonly number[];
 readonly planetCount:number; readonly asteroidBeltCount:number; readonly cometReservoir:number;
 readonly stabilityMargin:number; readonly seed:number;
}
export interface StarClusterParameters {
 readonly morphology:"open"|"globular"|"association"|"moving-group"; readonly radiusLy:number; readonly starCount:number;
 readonly massSolar:number; readonly ageGyr:number; readonly metallicity:number; readonly concentration:number;
 readonly massSegregation:number; readonly binaryFraction:number; readonly tidalTailLengthLy:number; readonly seed:number;
}

/** Reject malformed input at admission; silent clamping would conceal impossible requests. */
export function assertCosmosRange(name:string,value:number,min:number,max:number):number {
  if(!Number.isFinite(value)||value<min||value>max) throw new RangeError("Invalid cosmos parameter: "+name);
  return value;
}
/** Bound allocation-driving counts before typed arrays or geometry are allocated. */
export function assertCosmosCount(name:string,value:number,min:number,max:number):number {
  if(!Number.isSafeInteger(value)||value<min||value>max) throw new RangeError("Invalid cosmos count: "+name);
  return value;
}
