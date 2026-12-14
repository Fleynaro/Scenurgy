// Public entry point: implementation details remain within this workspace.
export { ContractFault } from "./values/fault";
export type { FaultCode } from "./values/fault";
export {
  canonicalJson,
  canonicalHash,
  decodeBoundedJson,
  defaultInputLimits,
} from "./values/canonical";
export { freezeData } from "./values/immutable";
export type { InputLimits } from "./values/canonical";
export { parseWorldSeed, seedFromBytes, randomWorldSeed, deriveSeedDigest } from "./values/seed";
export type { WorldSeed, SeedKey } from "./values/seed";
export { parseSymbol, parseLocalId, parseDurableId } from "./values/identity";
export type { QualifiedSymbol, LocalId, DurableId } from "./values/identity";
export { normalizeLengthTicks, normalizeQuantity, quantityUnits } from "./values/units";
export type { Dimension, Quantity } from "./values/units";
export { Catalog } from "./catalogue/catalog";
export type { ProviderParameterChoice } from "./catalogue/provider-parameters";
export type {
  SymbolKind,
  SymbolDefinition,
  DesignSchema,
  SubjectSchema,
  CatalogPack,
  PackPin,
  CatalogScope,
  DiscoveryQuery,
  DiscoveryPage,
} from "./catalogue/catalog";
export type { RequestShape, Vec2, Vec3, BoundedGraph } from "./spatial/shape";
export { binaryCoordinate, GeometryBudget, validatePolygon } from "./spatial/polygon";
export { planarContains, planarOverlaps, planarTicks } from "./spatial/planar";
export type { PlanarBounds, PlanarTicks } from "./spatial/planar";
export { verifyArtifactBytes } from "./catalogue/artifact";
export { loadCatalog } from "./catalogue/manifest";
export type { ManifestSource, ManifestLimits } from "./catalogue/manifest";
export {
  isSurfaceCell,
  isSurfaceIndex,
  surfaceCellMetres,
  surfaceGridVersion,
} from "./spatial/surface-grid";
export type { SurfaceCell } from "./spatial/surface-grid";
export { decodeStrictJson } from "./values/wire";
export type {
  OperandKind,
  OperandDomain,
  OperationSignature,
  PropertySchema,
  PropertyOwner,
  RelationSchema,
} from "./catalogue/schema";
