import {
  canonicalHash,
  canonicalJson,
  freezeData,
  loadCatalog,
  parseDurableId,
  parseSymbol,
} from "@scenurgy/contracts";
import type { SymbolDefinition } from "@scenurgy/contracts";

/** Names belong to this installation, never to the editable IDs of particular bodies. */
export const cosmosIds = freezeData({
  owner: parseDurableId("cosmos:system", ""),
  continuity: parseDurableId("cosmos:continuity", ""),
  frame: parseDurableId("cosmos:inertial", ""),
  setting: parseSymbol("cosmos:vacuum", ""),
  type: parseSymbol("cosmos:Arrangement", ""),
  surface: parseSymbol("cosmos:ObservedSurface", ""),
  body: parseSymbol("cosmos:CelestialBody", ""),
  provider: parseSymbol("cosmos:materialize", ""),
  design: parseSymbol("cosmos:staticSystem", ""),
  operation: parseSymbol("cosmos:matchesArrangement", ""),
  emission: parseSymbol("cosmos:radiance", ""),
  appearance: parseSymbol("cosmos:generatedSurface", ""),
  passive: parseSymbol("cosmos:displayOnly", ""),
});
export const cosmosContext = freezeData({
  setting: cosmosIds.setting,
  continuity: cosmosIds.continuity,
});
// The shared authority uses SI metres, not a screen-space box or the terrain lattice.
// ±10^30 m is the same finite domain as the pack's coordinate admission.
export const cosmosScope = freezeData({
  frame: cosmosIds.frame,
  min: [-1e30, -1e30, -1e30],
  max: [1e30, 1e30, 1e30],
} as const);
export const cosmosEdition = freezeData({
  version: "cosmos:static-arrangement/v1",
  bodyGeometry: "cosmos:local-indexed/v1",
  referenceSampling: "mid",
  maxTriangles: 350_000,
  maxBytes: 64 * 1024 * 1024,
  maxParts: 64,
  maxSourceBytes: 32768,
} as const);

async function install() {
  const c = cosmosIds;
  const packageDigest = await canonicalHash({ edition: cosmosEdition, scope: cosmosScope });
  const symbols: readonly SymbolDefinition[] = [
    { kind: "setting", id: c.setting, label: "Static celestial system without terrain" },
    { kind: "type", id: c.type, label: "Bounded astronomical arrangement" },
    { kind: "type", id: c.surface, label: "Named region of a measured celestial surface" },
    { kind: "type", id: c.body, label: "Celestial body or extended radiative structure" },
    { kind: "value", id: c.emission, label: "Observed light from a celestial source" },
    { kind: "value", id: c.appearance, label: "Procedural celestial surface" },
    {
      kind: "value",
      id: c.passive,
      label: "Display surface with no physical contact or gameplay optics claim",
    },
    {
      kind: "operation",
      id: c.operation,
      label: "Matches the exact canonical astronomical layout in SI metres",
      signature: { args: [{ kind: "entity" }, { kind: "text" }], result: { kind: "boolean" } },
    },
    {
      kind: "design",
      id: c.design,
      label: "Static positions and body-local verified surfaces",
      design: { type: c.type, edition: "v1", artifactDigest: packageDigest },
    },
    {
      kind: "provider",
      id: c.provider,
      label: "Celestial arrangement materializer",
      outputs: [c.type, c.body],
    },
  ];
  const manifest = {
    namespace: "cosmos",
    version: "1.0.0",
    schemaVersion: 1,
    dependencies: [],
    symbols,
  };
  const digest = await canonicalHash(manifest);
  const bytes = new TextEncoder().encode(canonicalJson(manifest));
  const metadata = await loadCatalog(
    [{ namespace: manifest.namespace, version: manifest.version, digest }],
    { read: (pin) => Promise.resolve(pin.digest === digest ? bytes : undefined) },
  );
  return Object.freeze({ catalog: metadata.lock, metadata, packageDigest });
}
let installed: ReturnType<typeof install> | undefined;

/** @returns The host-installed immutable catalog and provider edition. No geometry import. */
export const cosmosWorld = () => (installed ??= install());
