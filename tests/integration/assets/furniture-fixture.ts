import { expect } from "vitest";
import { AssetRegistry } from "@scenurgy/asset-runtime";
import type { BuiltAsset, PreparedAsset, ProviderData, ProviderInput } from "@scenurgy/asset-sdk";
import {
  canonicalHash,
  canonicalJson,
  loadCatalog,
  parseDurableId,
  parseLocalId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import { furniture, furnitureManifest } from "@scenurgy/furniture-pack";

/** @param value - Fixture durable ID. @returns Exact branded identity. */
const id = (value: string) => parseDurableId(value, "");

/** @returns Exact registry operation and bounded worker input fixture. */
export async function furnitureFixture(model: "spindle-chair" | "leaf-table" = "spindle-chair") {
  const pin = {
    namespace: furnitureManifest.namespace,
    version: furnitureManifest.version,
    digest: await canonicalHash(furnitureManifest),
  };
  const setting = {
    schemaVersion: 1,
    namespace: "test",
    version: "1.0.0",
    dependencies: [pin],
    symbols: [{ id: "test:home", kind: "setting", label: "Furniture fixture" }],
  };
  const settingPin = {
    namespace: setting.namespace,
    version: setting.version,
    digest: await canonicalHash(setting),
  };
  const sources = new Map([
    [pin.digest, canonicalJson(furnitureManifest)],
    [settingPin.digest, canonicalJson(setting)],
  ]);
  const catalog = await loadCatalog([pin, settingPin], {
    read: (requested) => {
      const manifest = sources.get(requested.digest);
      return Promise.resolve(
        manifest === undefined ? undefined : new TextEncoder().encode(manifest),
      );
    },
  });
  const scope = { setting: "test:home", continuity: id("fixture:story") };
  const registry = new AssetRegistry(catalog, furniture.current.link(pin));
  const type = "furniture:kind." + model;
  const provider = "furniture:make." + model;
  expect(registry.discover(type, scope)).toMatchObject([{ availability: "Linked" }]);
  const operation = registry.open(type, provider, scope);
  const token = {
    world: id("fixture:world"),
    timeline: id("fixture:main"),
    revision: 0,
    writerEpoch: 1,
    session: id("fixture:session"),
    branch: parseLocalId("root", ""),
    job: parseLocalId(model, ""),
  };
  const budget = { bytes: 6_000_000, triangles: 48_000, work: 128 };
  const input: ProviderInput<ProviderData> = {
    params: {},
    scope: { min: [-2, 0, -2], max: [2, 2, 2] },
    frame: id("fixture:room"),
    reads: [],
    dependencyFingerprint: await canonicalHash([]),
    catalog: catalog.lock,
    seed: parseWorldSeed(1729),
    feature: "hall/furniture/" + model,
    token,
    budget,
  };
  const control = { signal: new AbortController().signal };
  /** @param proposal - Assigned furniture shape and scope. @returns Pinned stock recipe. */
  async function prepare(proposal: ProviderInput<ProviderData>): Promise<PreparedAsset> {
    const result = await operation.prepare(proposal, control);
    if (result.kind !== "Witness") throw new Error("Expected prepared furniture, got " + result.kind);
    return result.value;
  }
  /** @param prepared - Previously checked recipe. @param level - Requested LOD. @returns Actual closed stock meshes. */
  async function build(prepared: PreparedAsset, level: number): Promise<BuiltAsset> {
    const result = await operation.build({ prepared, level, budget, token }, control);
    if (result.kind !== "Witness") throw new Error("Expected built furniture, got " + result.kind);
    return result.value;
  }
  const manifests = [
    { pin, text: canonicalJson(furnitureManifest) },
    { pin: settingPin, text: canonicalJson(setting) },
  ];
  return { input, prepare, build, control, operation, manifests };
}
