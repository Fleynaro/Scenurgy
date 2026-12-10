/** Fixture metadata only. Names denote plan capabilities, not installed provider IDs. */
export interface PresetFixture {
  /** Stable test-manifest key, never passed to provider implementations. */
  readonly id: string;
  /** Human-readable launcher label. */
  readonly label: string;
  /** Relative complexity, not a latency promise. */
  readonly complexity: "small" | "medium" | "large" | "stress";
  /** Default immutable World seed. */
  readonly seed: string;
  /** Intended initial focus, before a concrete World binding is available. */
  readonly focus: string;
  /** Required producer responsibilities from the Stage 1 starter catalog. */
  readonly capabilities: readonly string[];
  /** Independent expected checks; actual oracle implementations follow providers. */
  readonly evidence: readonly string[];
}

/**
 * Build a deeply immutable test record. No fixture knows provider implementation
 * details; concrete registered capability IDs and geometry witnesses are added
 * by the respective provider fixtures as they land.
 * @param id - Stable preset key.
 * @param label - Human-facing label.
 * @param complexity - Relative workload class.
 * @param seed - Default seed, safe integer shorthand.
 * @param focus - Intended initial focus.
 * @param capabilities - Required producer responsibilities.
 * @param evidence - Expected independent evidence checks.
 * @returns Frozen metadata record.
 */
function preset(id: string, label: string, complexity: PresetFixture["complexity"], seed: number,
  focus: string, capabilities: readonly string[], evidence: readonly string[]): PresetFixture {
  return Object.freeze({ id, label, complexity, seed: String(seed), focus,
    capabilities: Object.freeze([...capabilities]), evidence: Object.freeze([...evidence]) });
}

/** All ten mandatory planned examples; this is not a runnable preset registry. */
export const presetFixtures: readonly PresetFixture[] = Object.freeze([
  preset("P01", "Furniture studio", "small", 41001, "furnished room",
    ["InteriorLayout", "Chair", "Table", "Storage", "Bed", "Lamp", "Door", "Window", "Material"],
    ["part-slot override", "material cohesion and deliberate contrast", "support and clearance", "four sides and perspective"]),
  preset("P02", "Woodland retreat", "small", 41002, "clearing approach",
    ["TerrainSurface", "ForestDistribution", "Tree", "Rock", "River", "Path", "BridgeStructure", "BuildingShell", "InteriorLayout"],
    ["foundation contact", "dry approaches", "bridge/path continuity", "protected corridor", "lazy interior"]),
  preset("P03", "Alpine watershed", "medium", 41003, "ridge overlook",
    ["RegionLayout", "TerrainSurface", "Hydrology", "River", "Lake", "ForestDistribution", "Path"],
    ["downhill outlet connectivity", "slope-aware scattering", "tile seams", "bounded streaming"]),
  preset("P04", "Medieval market village", "medium", 41004, "market square",
    ["SettlementLayout", "TransportNetworkLayout", "ParcelLayout", "BuildingShell", "MarketStall", "Bench", "Lamp", "Well", "Fence"],
    ["frontage", "route access", "nonoverlap", "buildable plots", "coherent architecture"]),
  preset("P05", "River city", "large", 41017, "river crossing",
    ["RegionLayout", "TerrainSurface", "River", "ForestDistribution", "SettlementLayout", "TransportNetworkLayout", "BuildingShell", "BridgeStructure", "InteriorLayout"],
    ["c1-c12 river-town constraints", "twelve houses including hall", "two-floor hall", "reachable bridge route", "lazy interiors", "seam and extension"]),
  preset("P06", "Grand manor", "medium", 41006, "entrance",
    ["BuildingLayout", "BuildingShell", "RoomPartition", "Stair", "Door", "Window", "InteriorLayout", "Storage", "Material", "DungeonLayout"],
    ["stair opening", "usable routes", "exact cupboard fit", "floor isolation", "support/collision", "material provenance"]),
  preset("P07", "Underground labyrinth", "large", 41007, "exterior cave mouth",
    ["TerrainSurface", "CaveVolume", "DungeonLayout", "Corridor", "Portal", "VerticalRoute"],
    ["physical open throat", "route and cycle", "bottleneck", "vertical separation", "protected foundations", "cold section without teleport"]),
  preset("P08", "Modern urban district", "large", 41008, "street-level intersection",
    ["SettlementLayout", "TransportNetworkLayout", "RoadSegment", "Junction", "ParcelLayout", "Sidewalk", "Parking", "BuildingShell", "PublicSpace"],
    ["T/X junctions", "frontage", "protected pedestrian corridor", "height/footprint", "nonoverlap"]),
  preset("P09", "Sci-fi outpost", "medium", 41009, "landing pad",
    ["TerrainSurface", "LandingPad", "BuildingShell", "PinnedModel", "Material", "AttachmentPort"],
    ["exact authored pins", "distinct class instances", "setting eligibility", "named identity", "allowed variants", "two-setting restore"]),
  preset("P10", "Frontier region", "stress", 41010, "small reachable settlement area",
    ["RegionLayout", "TerrainSurface", "River", "TransportNetworkLayout", "SettlementLayout", "BridgeStructure", "Portal", "InteriorLayout"],
    ["sparse 100km scope", "bounded allocation", "safe frontier", "open/closed endpoint", "reservation persistence", "reverse order and restart"]),
]);
