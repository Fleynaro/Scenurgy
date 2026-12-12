export { ReliefSampler, reliefVersion } from "./terrain/relief";
export type { ReliefBand, ReliefRecipe } from "./terrain/relief";
export { TerrainTileBuilder, terrainEdgeProfile, terrainMeshVersion } from "./builders/tile";
export type {
  TerrainHeightSource,
  TerrainTile,
  TerrainTileOptions,
  TerrainSide,
  TerrainDetail,
} from "./builders/tile";
export { DrainageField, drainageVersion } from "./hydrology/drainage";
export type {
  DrainageSurface,
  DrainageGrid,
  DrainageOutlet,
  DrainageOptions,
  DrainageResult,
  DrainageSample,
} from "./hydrology/drainage";
export { traceSpillLake } from "./hydrology/lake";
export type { LakeWitness, LakeResult, LakeOptions } from "./hydrology/lake";
export { VegetationDistribution } from "./vegetation/distribution";
export { VegetationContextMissing, vegetationVersion } from "./vegetation/contract";
export type {
  MissingVegetationRead,
  VegetationRecipe,
  VegetationGround,
  VegetationGroundSample,
  VegetationOptions,
  VegetationCandidate,
  VegetationTile,
  VegetationTileBinding,
} from "./vegetation/contract";
export { solveRiverLevels } from "./hydrology/river-level";
export type {
  RiverLevelResult,
  RiverLevelOptions,
  RiverProfile,
  RiverStation,
  WaterWindow,
} from "./hydrology/river-level";
export { ReliefVegetationGround } from "./vegetation/relief-ground";
export type { ReliefGroundWindow, VegetationExclusion } from "./vegetation/relief-ground";
export { buildCoarseTreePrototype, treePrototypeVersion } from "./builders/tree/prototype";
export type { CoarseTreePrototype } from "./builders/tree/prototype";
export { buildLakeMesh, lakeMeshRequest } from "./builders/water-mesh";
export type {
  LakeBank,
  LakeMeshRequest,
  LakeMeshResult,
  WaterMesh,
  LakeMeshOptions,
} from "./builders/water-mesh";
export { buildRiverReach, verifyRiverReach } from "./hydrology/river-reach";
export { riverReachVersion } from "./hydrology/river-reach-contract";
export type {
  RiverFootprint,
  RiverReachRequest,
  RiverReachMesh,
  RiverReachOptions,
  RiverReachRefusal,
  RiverReachResult,
  RiverReachVerification,
} from "./hydrology/river-reach-contract";
export { SubtractiveVolumeBuilder } from "./volumetric/builder";
export { traceVoidBoundary, voidBoundaryVersion, voidWindowLimits } from "./volumetric/implicit";
export type { VoidWindow, VoidBoundary } from "./volumetric/implicit";
export type { VoidContour } from "./volumetric/tetrahedra";
export { verifyTerrainPortal, verifyTerrainWalk } from "./volumetric/portal";
export { subtractiveVolumeVersion, volumeLimits } from "./volumetric/contract";
export type {
  SubtractiveVolume,
  TerrainPortal,
  TerrainWalkVerification,
  VolumeBuild,
  VolumeOptions,
  VolumeSurface,
  PortalMetrics,
  PortalVerification,
  VoxelBox,
} from "./volumetric/contract";
export { verifyChamberNetwork } from "./volumetric/topology/verify";
export type {
  ChamberFootprint,
  ChamberRelation,
  ChamberNetworkQuery,
  ChamberNetworkResult,
  ChamberNetworkWitness,
  ChamberRoute,
} from "./volumetric/topology/contract";
