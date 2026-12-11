import {
  canonicalHash,
  canonicalJson,
  loadCatalog,
  parseDurableId,
  parseWorldSeed,
  surfaceGridVersion,
} from "@scenurgy/contracts";
import type { WorldSeed } from "@scenurgy/contracts";
import { reliefVersion, terrainMeshVersion, ReliefSampler } from "@scenurgy/nature-pack";
import type { ReliefRecipe } from "@scenurgy/nature-pack";

/** The probe explicitly owns one fixed, discoverable relief design, not a global terrain authority. */
export const reliefPredicate = "nature:reliefAtLeast";
export const terrainDesign = "nature:upland-v1";
export const terrainOwner = parseDurableId("terrain:region", "");
export const terrainFrame = parseDurableId("terrain:surface", "");
/** Both level-of-detail and signed-cell ownership policy are covered by the edition pin. */
const profile = {
  id: terrainDesign,
  frame: terrainFrame,
  featureKey: "reference/upland",
  datumMm: 0,
  bands: [
    { kind: "smooth", wavelengthM: 96, amplitudeMm: 16000 },
    { kind: "ridge", wavelengthM: 28, amplitudeMm: 6500 },
  ],
  domain: { min: { x: -1, z: 0 }, maxExclusive: { x: 2, z: 1 } },
  grid: surfaceGridVersion,
  relief: reliefVersion,
  mesh: terrainMeshVersion,
} as const;

/** Recreate only the explicitly supported edition. A new profile must have a new design identity and pin. */
export async function terrainInstallation() {
  const artifactDigest = await canonicalHash(profile);
  const manifest = {
    schemaVersion: 1,
    namespace: "nature",
    version: "0.2.0",
    dependencies: [],
    symbols: [
      { id: "nature:uplands", kind: "setting", label: "Uplands" },
      { id: "nature:Terrain", kind: "type", label: "Terrain region" },
      {
        id: reliefPredicate,
        kind: "operation",
        label: "Minimum vertical relief on the reference triangulation",
        signature: {
          args: [{ kind: "entity" }, { kind: "number", dimension: "length" }],
          result: { kind: "boolean" },
        },
      },
      {
        id: terrainDesign,
        kind: "design",
        label: "Upland relief",
        design: { type: "nature:Terrain", edition: "v1", artifactDigest },
      },
    ],
  };
  const digest = await canonicalHash(manifest);
  const catalog = await loadCatalog(
    [{ namespace: manifest.namespace, version: manifest.version, digest }],
    {
      read: (p) =>
        Promise.resolve(
          p.digest === digest ? new TextEncoder().encode(canonicalJson(manifest)) : undefined,
        ),
    },
  );
  const resolved = catalog.resolve(
    terrainDesign,
    "design",
    { setting: "nature:uplands" },
    "/design",
  );
  if (resolved.design?.artifactDigest !== artifactDigest)
    throw new Error("Missing exact terrain design");
  return { catalog: catalog.lock, artifactDigest, metadata: catalog };
}

/** Keep a bounded immutable profile in each realm. Never index this cache by a command, seed or camera. */
let retained: ReturnType<typeof terrainInstallation> | undefined;
export const installedTerrain = () => (retained ??= terrainInstallation());

/** Derive all relief inputs from an approved edition and the committed World seed. */
export function terrainRecipe(seed: WorldSeed): ReliefRecipe {
  return {
    seed: parseWorldSeed(seed),
    frame: profile.frame,
    featureKey: profile.featureKey,
    datumMm: profile.datumMm,
    bands: profile.bands.map((b) => ({ ...b })),
  };
}

/** No caller can request a neighborhood outside the authorized bounded design. */
export function terrainDomain() {
  return {
    frame: terrainFrame,
    min: { ...profile.domain.min },
    maxExclusive: { ...profile.domain.maxExclusive },
  };
}
/** Verify the full seed/feature/coordinate policy before accepting a detached demand. */
export async function terrainSampler(seed: WorldSeed, catalog: string, pin: string) {
  const installed = await installedTerrain();
  if (installed.catalog !== catalog) throw new Error("Unavailable terrain catalog lock");
  const sampler = await ReliefSampler.prepare(terrainRecipe(seed));
  if (sampler.digest !== pin) throw new Error("Changed terrain recipe");
  return sampler;
}
