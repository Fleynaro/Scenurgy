// Public entry point: implementation details remain within this workspace.
export { ContractFault } from "./fault";
export type { FaultCode } from "./fault";
export { canonicalJson, canonicalHash, decodeBoundedJson, defaultInputLimits } from "./canonical";
export type { InputLimits } from "./canonical";
export { parseWorldSeed, seedFromBytes, randomWorldSeed, deriveSeedDigest } from "./seed";
export type { WorldSeed, SeedKey } from "./seed";
export { decodeStrictJson } from "./wire";
export { parseSymbol, parseLocalId, parseDurableId } from "./identity";
export type { QualifiedSymbol, LocalId, DurableId } from "./identity";
export { normalizeQuantity } from "./units";
export type { Dimension, Quantity } from "./units";
export { Catalog } from "./catalog";
export type { SymbolKind, SymbolDefinition, CatalogPack, PackPin, CatalogScope, DiscoveryQuery, DiscoveryPage } from "./catalog";
export type { OperandKind, OperandDomain, OperandSchema, DomainVariable, OperationSignature, PropertySchema, PropertyOwner, RelationSchema, MetricSchema } from "./schema";
export { GenerationGateway } from "./gateway";
export type { GenerationAuthority, GenerationIR, Admission, Role, Constraint, Term } from "./gateway";
export type { RequestShape, Vec2, Vec3 } from "./shape";
