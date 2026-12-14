import { AssetRegistry } from "@scenurgy/asset-runtime";
import type { PreparedAsset, ProviderData } from "@scenurgy/asset-sdk";
import { buildingsManifest, linkApartment } from "@scenurgy/buildings-pack";
import {
  canonicalHash,
  canonicalJson,
  loadCatalog,
  parseDurableId,
  parseLocalId,
  parseWorldSeed,
} from "@scenurgy/contracts";

/** An unrelated setting tests eligibility without loading a neighbourhood or a gallery example. */
export const scope = { setting: "district:block" };
/** The host limits apply again on every call, independently of a provider's LOD estimates. */
export const budget = { work: 128, triangles: 250000, bytes: 16 * 1024 * 1024 };

/** @returns A fresh catalog, operation, job fence and helpers for one shared residential test site.
 * The 1 km cube accommodates the full height domain. Individual tests can tighten the
 * envelope on the returned public operation without replacing the registered provider. */
export async function fixture() {
  const { namespace, version } = buildingsManifest;
  const pin = { namespace, version, digest: await canonicalHash(buildingsManifest) };
  const district = {
    schemaVersion: 1,
    namespace: "district",
    version: "1.0.0",
    dependencies: [pin],
    symbols: [{ id: scope.setting, kind: "setting", label: "Apartment fixture district" }],
  };
  const site = {
    namespace: district.namespace,
    version: district.version,
    digest: await canonicalHash(district),
  };
  const encoder = new TextEncoder();
  const sources = new Map([
    [pin.digest, encoder.encode(canonicalJson(buildingsManifest))],
    [site.digest, encoder.encode(canonicalJson(district))],
  ]);
  const catalog = await loadCatalog([pin, site], {
    read: (requested) => Promise.resolve(sources.get(requested.digest)),
  });
  const registry = new AssetRegistry(catalog, [linkApartment(pin)]);
  const operation = registry.open("buildings:ApartmentBuilding", "buildings:apartments", scope);
  const frame = parseDurableId("fixture:residential", "");
  const token = {
    world: frame,
    timeline: frame,
    session: frame,
    revision: 0,
    writerEpoch: 1,
    branch: parseLocalId("base", ""),
    job: parseLocalId("apartments", ""),
  };
  const control = { signal: new AbortController().signal };
  const input = {
    frame,
    token,
    budget,
    catalog: catalog.lock,
    seed: parseWorldSeed(6521),
    feature: "district/block/housing",
    reads: [],
    dependencyFingerprint: await canonicalHash([]),
    params: {},
    scope: { min: [-500, -500, -500], max: [500, 500, 500] } as const,
  };
  /** @param params - Sparse public controls without viewer fields.
   * @param seed - Repeatable world seed. @returns Registry-validated construction and data. */
  async function prepare(params: ProviderData = {}, seed = 6521) {
    const result = await operation.prepare(
      { ...input, params, seed: parseWorldSeed(seed) },
      control,
    );
    if (result.kind !== "Witness")
      throw Error("Apartment preparation failed " + JSON.stringify(result));
    return result.value;
  }
  /** @param prepared - Sealed or restored construction inventory. @param level - Provider detail level.
   * @returns Actual geometry checked against the catalog, recipe, byte and triangle allowances. */
  async function build(prepared: PreparedAsset, level: number) {
    const result = await operation.build({ prepared, level, budget, token }, control);
    if (result.kind !== "Witness") throw Error("Apartment build failed " + JSON.stringify(result));
    return result.value;
  }
  return { catalog, pin, registry, operation, input, control, prepare, build };
}
