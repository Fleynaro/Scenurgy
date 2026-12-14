export { GableCottageBuilder, buildCottageShell } from "./cottage/builder";
export { cottageShellVersion, cottageShellProfile } from "./cottage/profile";
export type {
  CottageShell,
  CottageContactMesh,
  CottageRenderPart,
  CottageShellRequest,
  CottageShellOptions,
  CottageShellVerification,
} from "./cottage/profile";
export { verifyCottageShell } from "./cottage/verify";
export * from "./hall-shell";
export * from "./hall-stair";
export * from "./crossing-deck";
export { buildHallApron, hallApronProfile } from "./infrastructure/entry-apron";
export {
  levelPavementVersion,
  materializeLevelPavement,
  verifyLevelPavement,
  type LevelPavementRequest,
  type LevelPavement,
} from "./infrastructure/level-pavement";
export { planGroundApproach } from "./infrastructure/ground-approach";
export type {
  ApproachCell,
  GroundApproach,
  GroundArrivalDomain,
  GroundApproachResult,
  GroundApproachLimits,
  GroundHeightGrid,
  GridHeading,
  ProtectedRect,
  SurveyedStation,
} from "./infrastructure/ground-approach";
export { verifyFlushEntrance, type FlushEntranceReadback } from "./geometry/flush-entrance";
