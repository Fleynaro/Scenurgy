// Testable detached planner only. Not part of the installed writer/reader set.
export {
  discoverySide,
  siteDiscoveryPartition,
  scopeDiscovery as planRegionalCrossingScope,
  type DiscoveryEdgeInput,
  type RegionalDiscoveryPolicy,
} from "./site/regions/discovery-scope";
export * from "./site/regions/discovery-crossing";
