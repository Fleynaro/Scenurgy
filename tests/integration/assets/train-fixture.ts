import { AssetRegistry } from "@scenurgy/asset-runtime";
import type { PreparedAsset, ProviderData } from "@scenurgy/asset-sdk";
import { trainsManifest, linkTrain } from "@scenurgy/vehicles-pack/trains";
import {
  canonicalHash,
  canonicalJson,
  loadCatalog,
  parseDurableId,
  parseLocalId,
  parseWorldSeed,
} from "@scenurgy/contracts";

const provider = "trains:rollingStock",
  type = "trains:Train",
  design = "trains:consist-v1";
const scope = { setting: "test:street" };
const budget = { work: 128, triangles: 250000, bytes: 16 * 1024 * 1024 };
const control = { signal: new AbortController().signal };

/** @returns A registry linked to the real pack and a completely unrelated
 * test setting. The pack should not need a named gallery preset, a particular
 * production setting or an app-owned rule to become eligible. */
export async function fixture() {
  const pin = {
    namespace: trainsManifest.namespace,
    version: trainsManifest.version,
    digest: await canonicalHash(trainsManifest),
  };
  const setting = {
    schemaVersion: 1,
    namespace: "test",
    version: "1.0.0",
    dependencies: [pin],
    symbols: [{ id: scope.setting, kind: "setting", label: "Street fixture" }],
  };
  const site = {
    namespace: setting.namespace,
    version: setting.version,
    digest: await canonicalHash(setting),
  };
  const sources = new Map([
    [pin.digest, canonicalJson(trainsManifest)],
    [site.digest, canonicalJson(setting)],
  ] as const);
  const catalog = await loadCatalog([pin, site], {
    read: (requested) => {
      const value = sources.get(requested.digest);
      return Promise.resolve(value === undefined ? undefined : new TextEncoder().encode(value));
    },
  });
  const registry = new AssetRegistry(catalog, [linkTrain(pin)]);
  const operation = registry.open(type, provider, scope);
  const frame = parseDurableId("fixture:street", "");
  const token = {
    world: frame,
    timeline: frame,
    session: frame,
    revision: 0,
    writerEpoch: 1,
    branch: parseLocalId("base", ""),
    job: parseLocalId("train", ""),
  };
  const input = {
    frame,
    token,
    budget,
    catalog: catalog.lock,
    seed: parseWorldSeed(1729),
    feature: "street/parking/vehicle",
    reads: [],
    dependencyFingerprint: await canonicalHash([]),
    params: {},
    scope: { min: [-160, -1, -160], max: [160, 80, 160] } as const,
  };
  /** @param params - Complete or sparse public pins. @param seed - Deterministic world seed.
   * @returns A prepared witness, with sealed data checked by the registry. */
  async function prepare(params: ProviderData = {}, seed = 1729) {
    const result = await operation.prepare(
      { ...input, params, seed: parseWorldSeed(seed) },
      control,
    );
    if (result.kind !== "Witness")
      throw Error("Train preparation failed: " + JSON.stringify(result));
    return result.value;
  }
  /** @param prepared - Registry-approved preparation. @param level - Requested representation.
   * @returns SDK-verified buffers after checking the actual job budget and slot coverage. */
  async function build(prepared: PreparedAsset, level: number) {
    const result = await operation.build({ prepared, level, budget, token }, control);
    if (result.kind !== "Witness") throw Error("Train build failed: " + JSON.stringify(result));
    return result.value;
  }
  return { catalog, pin, registry, operation, input, prepare, build };
}

export { control, provider, type as stockType, scope, budget, design };
