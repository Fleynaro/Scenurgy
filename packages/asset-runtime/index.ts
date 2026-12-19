export { AssetRegistry, NoProvider } from "./registry";
export type { ProviderOffer } from "./registry";
export { importStaticGlb } from "./static-glb";
export type { StaticGlbDesign, StaticGlbOptions } from "./static-glb";
export { createSurfacePalette, linkSurfaceProfiles } from "./surface-palette";
export type { ResolvedSurface, SurfaceLookup } from "./surface-palette";
export type { LinearRgb, SurfaceColor, SurfaceProfile } from "@scenurgy/asset-sdk";
export { readBundledGlb } from "./bundled-glb";
export {
  cueOnContact,
  sampleRigLook,
  type RigLook,
  checkpointMotion,
  restoreMotion,
  MotionBatch,
  type MotionActor,
  type MotionCheckpoint,
} from "./motion";
export { composeOutfit } from "./equipment/compose";

export { prepareFlatFracture } from "./fracture";
export type {
  BondWear,
  FlatFractureInput,
  FlatFracturePlan,
  FlatFractureState,
  FractureIsland,
} from "./fracture";
export { projectJoineryFracture } from "./fracture-view";
export type { JoineryFragment, JoineryFractureRequest, JoineryFractureView } from "./fracture-view";
export type {
  GalleryDamageSession,
  FractureHit,
  FractureShard,
  FractureDelta,
} from "./damage/types";
export { GallerySurfaceIndex } from "./damage/survey";
export { createGalleryDamageSession } from "./damage/session";
export type { DetachedSection } from "./damage/types";

export { installAssetPacks, type AssetPackRegistration } from "./installation";

export {
  breachStock,
  subtractStock,
  stockDistance,
  type StockBox,
  type Breach,
} from "./damage/structural";

export { paneContact, readPane, type Pane } from "./damage/glazing";
export { readStockBox, cladPost } from "./damage/building-stock";
export { breachBuilding, type BuildingDelta } from "./damage/building-breach";
