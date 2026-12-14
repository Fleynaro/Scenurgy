// Detached previews only. Not part of the durable writer or resident source.
export {
  canonicalDiscoveryEdge,
  discoverySide,
  includesDiscoveryCell,
  siteDiscoveryPartition,
  scopeDiscovery as planRegionalCrossingScope,
  scopeDiscovery as planRegionalDiscoveryScope,
  type DiscoveryAnchor,
  type DiscoveryEdgeInput,
  type DiscoveryScope,
  type RegionalDiscoveryPolicy,
} from "./site/regions/discovery-scope";
export * from "./site/regions/discovery-crossing";
export * from "./site/regions/discovery-settlement";
