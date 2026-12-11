import {
  canonicalHash,
  canonicalJson,
  freezeData,
  loadCatalog,
  parseDurableId,
  parseSymbol,
} from "@scenurgy/contracts";
import type { SymbolDefinition } from "@scenurgy/contracts";
import { subtractiveVolumeVersion, volumeLimits } from "@scenurgy/nature-pack";
import { steppedGroundProfile } from "../reference-surveys/stepped-ground";

/** This installed adapter binds generic static geometry meanings, not UI ids, story names or
 * hand-authored portal choices. One lock and one provider serve all positions and directions. */
export const portalIds = freezeData({
  type: parseSymbol("rock:PortalSection", ""),
  operation: parseSymbol("rock:supportsExteriorPassage", ""),
  design: parseSymbol("rock:subtractiveBoundary", ""),
  provider: parseSymbol("rock:materializeEarth", ""),
  setting: parseSymbol("rock:surveyed", ""),
  continuity: parseDurableId("rock:continuity", ""),
  owner: parseDurableId("rock:section", ""),
  claim: parseDurableId("rock:section-reservation", ""),
});
export const portalContext = freezeData({
  setting: portalIds.setting,
  continuity: portalIds.continuity,
});
export const portalScope = freezeData({
  frame: steppedGroundProfile.frame,
  min: [0, -2, 0],
  max: [12, 7, 12],
} as const);
export const intentVersion = "world-host:cardinal-terrain-portal/v1";
async function install() {
  const s = portalIds;
  const digest = await canonicalHash({
    host: intentVersion,
    material: subtractiveVolumeVersion,
    limits: volumeLimits,
    profile: steppedGroundProfile,
  });
  const symbols: readonly SymbolDefinition[] = [
    { kind: "setting", id: s.setting, label: "Complete bounded substrate survey" },
    { kind: "value", id: "rock:stone", label: "Solid stone substance" },
    { kind: "value", id: "rock:neutralStone", label: "Neutral stone appearance" },
    {
      kind: "value",
      id: "rock:staticSurvey",
      label: "Static reference ground without fracture simulation",
    },
    {
      kind: "type",
      id: s.type,
      label: "Material volume with a traversable exterior-to-interior passage",
    },
    {
      kind: "operation",
      id: s.operation,
      label:
        "Supported path from open exterior to covered interior at the required width and headroom",
      signature: {
        args: [
          { kind: "entity" },
          { kind: "geometry" },
          { kind: "number", dimension: "length" },
          { kind: "number", dimension: "length" },
        ],
        result: { kind: "boolean" },
      },
    },
    {
      kind: "design",
      id: s.design,
      label: "Subtracted continuous rock boundary",
      design: { type: s.type, edition: "v1", artifactDigest: digest },
    },
    {
      kind: "provider",
      id: s.provider,
      label: "Closed volumetric boundary materialization",
      outputs: [s.type],
    },
  ];
  const manifest = {
    namespace: "rock",
    version: "1.0.0",
    schemaVersion: 1,
    dependencies: [],
    symbols,
  };
  const pin = await canonicalHash(manifest),
    bytes = new TextEncoder().encode(canonicalJson(manifest));
  const metadata = await loadCatalog(
    [{ namespace: manifest.namespace, version: manifest.version, digest: pin }],
    { read: (p) => Promise.resolve(p.digest === pin ? bytes : undefined) },
  );
  return { catalog: metadata.lock, metadata, packageDigest: digest };
}
let retention: ReturnType<typeof install> | undefined;
/** @returns The exact immutable metadata lock and physical edition linked by this host. */
export const installedTerrainPortals = () => (retention ??= install());
