import {
  canonicalHash,
  canonicalJson,
  freezeData,
  loadCatalog,
  parseDurableId,
  parseSymbol,
} from "@scenurgy/contracts";
import type { SymbolDefinition } from "@scenurgy/contracts";

/** Edition symbols belong to the installation, never to editable module IDs. */
export const levelsIds = freezeData({
  owner: parseDurableId("levels:assembly", ""),
  continuity: parseDurableId("levels:continuity", ""),
  frame: parseDurableId("levels:floorFrame", ""),
  setting: parseSymbol("levels:interior", ""),
  type: parseSymbol("levels:Assembly", ""),
  room: parseSymbol("levels:Chamber", ""),
  link: parseSymbol("levels:Passage", ""),
  provider: parseSymbol("levels:materialize", ""),
  design: parseSymbol("levels:staticAssembly", ""),
  operation: parseSymbol("levels:matchesGraph", ""),
  staticShell: parseSymbol("levels:staticShell", ""),
});
export const levelsContext = freezeData({
  setting: levelsIds.setting,
  continuity: levelsIds.continuity,
});
// Bounds cover the planner's ±1024 m centreline frame plus both facing
// trim layers. They are an authority limit, not one claim per room.
export const levelsScope = freezeData({
  frame: levelsIds.frame,
  min: [-1032, -1032, -1032],
  max: [1032, 1032, 1032],
} as const);
export const levelsEdition = freezeData({
  version: "levels:shell/v1",
  contacts: "indexed.f32/v1",
  lod: 0,
  maxTriangles: 390000,
  maxBytes: 32 * 1024 * 1024,
  maxModules: 80,
  maxSource: 32768,
} as const);
async function install() {
  const c = levelsIds;
  const packageDigest = await canonicalHash({ edition: levelsEdition, scope: levelsScope });
  const symbols: readonly SymbolDefinition[] = [
    { kind: "setting", id: c.setting, label: "Connected architectural interiors" },
    { kind: "type", id: c.type, label: "Static modular interior" },
    { kind: "type", id: c.room, label: "Fitted room" },
    { kind: "type", id: c.link, label: "Section transition" },
    { kind: "value", id: c.staticShell, label: "No fracture simulation" },
    {
      kind: "operation",
      id: c.operation,
      label: "Fits the architectural graph with all specified dimensions",
      signature: { args: [{ kind: "entity" }, { kind: "text" }], result: { kind: "boolean" } },
    },
    {
      kind: "design",
      id: c.design,
      label: "Authored module graph and structural contact",
      design: { type: c.type, edition: "v1", artifactDigest: packageDigest },
    },
    {
      kind: "provider",
      id: c.provider,
      label: "Verified level shell",
      outputs: [c.type, c.room, c.link],
    },
  ];
  const manifest = {
    namespace: "levels",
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
export const levelsWorld = () => (installed ??= install());
