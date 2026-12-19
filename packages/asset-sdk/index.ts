export type {
  AssetBounds,
  AssetConstruction,
  AssetLod,
  AssetPart,
  AttachmentPort,
  BodyRecipe,
  ColliderRecipe,
  ContactShape,
  FractureBond,
  FracturePiece,
  FracturePolicy,
  LocalPose,
  OpticalSurface,
  PrimitiveShape,
  SupportPort,
  SurfaceSlot,
} from "./construction";
export type { BuiltAsset, GeometryBatch, SurfaceMapping, SurfaceRange } from "./geometry";
export type {
  AssetRecipeRecord,
  BuildRequest,
  PreparedAsset,
  Provider,
  ProviderBudget,
  ProviderControl,
  ProviderData,
  ProviderInput,
  ProviderJobToken,
  ProviderRead,
  ProviderReadRequest,
  ProviderResult,
} from "./provider";
export type { FloorEvidence } from "./floor-support";
export { validateBuiltAsset, validatePreparedAsset } from "./validation";
export { validateProjectedAssetBindings } from "./projected-bindings";
export type { AssetProjectionBindings } from "./projected-bindings";
export type { AssetValidationOptions } from "./validation";
export type { GeometryReport } from "./check-geometry";
export { applyPose, composePoses, rotateVector } from "./pose";
export { checkBounds as validateAssetBounds, checkPose as validateLocalPose } from "./check-values";
export {
  assetRecipeLimits,
  canonicalAssetRecipe,
  decodeAssetRecipeRecord,
  hashAssetRecipe,
  sealAssetRecipe,
} from "./recipe";
export type { LinearRgb, SurfaceColor, SurfaceProfile } from "./surface-profile";
export { linkAssetProvider } from "./link";
export type {
  AssetOperation,
  AssetProviderEdition,
  AssetProviderPack,
  InstalledProvider,
  ProviderLink,
} from "./link";
export { encodeTerrainContact, decodeTerrainContact } from "./terrain-contact";
export type { TerrainContactLimits } from "./terrain-contact";
export {
  galleryFlowStride,
  isGalleryStock,
  isGalleryPlumeOutlets,
  isWindowRoom,
  validGalleryStock,
  validGalleryOpticalBeam,
  galleryPlanarReflection,
  galleryPlanarGroup,
  type GalleryPlanarReflection,
  type GalleryPlanarGroup,
  type GalleryOpticalBeam,
  type GalleryStock,
  type WindowRoom,
} from "./gallery";
export { galleryJson } from "./gallery-json";
export { validGalleryAnalyticPaint, type GalleryAnalyticPaint } from "./gallery-analytic-paint";
export { availableCameraLocations, type GalleryCameraLocation } from "./gallery-camera";
export { stagedGallery } from "./gallery-stage";
export { withGalleryFracture } from "./gallery-fracture-card";
export { galleryPracticals, galleryPracticalSurvey } from "./gallery-practicals";
export { GallerySurfaceMapBudget, type GallerySurfaceMap } from "./gallery-surface-map";
export type {
  GalleryValues,
  GalleryField,
  GalleryPreset,
  GalleryBuilder,
  GalleryMesh,
  GalleryTextureQuality,
  GalleryGeometryQuality,
  GalleryBuildContext,
  GalleryDetail,
  GalleryStage,
  GalleryModel,
  GalleryPlumeOutlet,
} from "./gallery";
export type {
  AssetRig,
  AssetSkin,
  MotionClip,
  JointTrack,
  RigJoint,
  RigExpression,
  VertexMorph,
} from "./rig";
export { rigBuffers } from "./check-rig";
export type { EnvironmentField, EnvironmentProjection, EnvironmentProvider } from "./environment";
export type * from "./motion";

export {
  canonicalWearableSlots,
  planWearableComposition,
  wearableLayers,
  wearableConflict,
} from "./wearable";
export type {
  BodyMorphChannel,
  BodyRegionId,
  CharacterAppearanceTarget,
  CharacterMorphologyProfile,
  EquippedWearable,
  OutfitRecipe,
  WearableCompositionPlan,
  WearableDefinition,
  WearableDiagnostic,
  WearableFitProfile,
  WearableLayer,
  WearableRigProfile,
  WearableSlotDefinition,
  WearableSlotId,
} from "./wearable";
export { defineWearable } from "./equipment/contract";
export type {
  EquipmentAnchor,
  EquipmentBody,
  OutfitItem,
  OutfitPreset,
  WearableFitContext,
  WearableBuilder,
  WearableProvider,
} from "./equipment/contract";
export { fittedShell, rigidSkin, outwardTriangle } from "./equipment/fit";
export { checkedGalleryValues } from "./gallery-values";
export { WearableMesh, wearableBounds, wearableColor } from "./wearable-mesh";
export type { WearableFinish, WearableRing, WearablePoint } from "./wearable-mesh";
export { verticalBearing, verticalBearingRecipeField } from "./vertical-bearing";
export type {
  VerticalMountCandidate,
  VerticalMountReference,
  VerticalMountMaterializer,
  VerticalPatch,
} from "./vertical-bearing";
export type { FractureComponent, FractureCoreKind, FractureRecipe } from "./gallery-fracture";
export { galleryContactRadius } from "./gallery-fracture";

export * from "./gallery-light-controls";
export { galleryEmitterBanks, type GalleryEmitterBank } from "./gallery-emitter-banks";
export { triangleTouchesBox, type ClearanceBox } from "./clearance-box";
export {
  measureStaticPlacement,
  type PlacementEvidence,
  type StaticPlacement,
  type StaticPlacementOptions,
  type SurfaceSample,
} from "./static-placement";
export { readHorizontalDatum, type HorizontalDatumDemand } from "./horizontal-datum";
export {
  sealMeshLayer,
  sealNumericMeshBuffer,
  maxNumericMeshEvidenceItems,
  type ContactRenderLayers,
} from "./mesh-witness";
export * from "./gallery-overlays";
export * from "./gallery-water";

export { isGalleryContactResponse } from "./gallery-contact";
export type { GalleryContactResponse } from "./gallery-contact";
