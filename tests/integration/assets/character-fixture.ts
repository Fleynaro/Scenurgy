import {
  canonicalHash,
  canonicalJson,
  loadCatalog,
  parseDurableId,
  parseLocalId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import type { PreparedAsset, ProviderData } from "@scenurgy/asset-sdk";
import {
  charactersManifest,
  type charactersManifest1_0,
  type charactersManifest1_1,
  type charactersManifest1_2Motion,
  type charactersManifest1_2Species,
  type charactersManifest1_3,
} from "@scenurgy/characters-deprecated-pack";
import { linkWorkerAssetRegistry } from "../../../apps/client/assets/committed/worker-asset-registry";

export const humanBudget = { work: 128, triangles: 50000, bytes: 8 * 1024 * 1024 };
export const control = { signal: new AbortController().signal };

/** @param pack - Exact manifest edition requested by the save.
 * @param product - Select a registered product, scoped to the same rehearsal setting.
 * @returns A real worker installation in an unrelated setting. Neither the
 * gallery card nor the editor is used to link or prepare these witnesses. */
export async function characterFixture(
  pack:
    | typeof charactersManifest
    | typeof charactersManifest1_0
    | typeof charactersManifest1_1
    | typeof charactersManifest1_2Motion
    | typeof charactersManifest1_2Species
    | typeof charactersManifest1_3 = charactersManifest,
  product: "human" | "species" = "human",
) {
  const budget =
    product === "human" ? humanBudget : { work: 128, triangles: 80000, bytes: 10 * 1024 * 1024 };
  const pin = {
    namespace: pack.namespace,
    version: pack.version,
    digest: await canonicalHash(pack),
  };
  const setting = {
    schemaVersion: 1,
    namespace: "rehearsal",
    version: "1.0.0",
    dependencies: [pin],
    symbols: [{ id: "rehearsal:room", kind: "setting", label: "Rehearsal room" }],
  };
  const stage = {
    namespace: setting.namespace,
    version: setting.version,
    digest: await canonicalHash(setting),
  };
  const bytes = new Map(
    [pack, setting].map((x, i) => [
      i ? stage.digest : pin.digest,
      new TextEncoder().encode(canonicalJson(x)),
    ]),
  );
  const catalog = await loadCatalog([pin, stage], {
    read: (requested) => Promise.resolve(bytes.get(requested.digest)),
  });
  const registry = await linkWorkerAssetRegistry(catalog, control.signal);
  const operation = registry.open(
    product === "human" ? "person" : "alien",
    "characters:" + product,
    { setting: "rehearsal:room" },
  );
  const frame = parseDurableId("fixture:studio", "");
  const token = {
    world: frame,
    timeline: frame,
    session: frame,
    revision: 0,
    writerEpoch: 1,
    branch: parseLocalId("main", ""),
    job: parseLocalId("visitor", ""),
  };
  const input = {
    frame,
    token,
    budget,
    catalog: catalog.lock,
    seed: parseWorldSeed(615),
    feature: "visitor",
    reads: [],
    dependencyFingerprint: await canonicalHash([]),
    scope: { min: [-2, 0, -2], max: [2, 3, 2] } as const,
  };
  /** @param params - Pins independent of gallery examples. @returns Verified preparation. */
  async function prepare(params: ProviderData = {}) {
    const value = await operation.prepare({ ...input, params }, control);
    if (value.kind !== "Witness") throw Error("Expected character preparation");
    return value.value;
  }
  /** @param prepared - Accepted descriptor. @param level - Detail index. @returns Validated fresh geometry. */
  async function build(prepared: PreparedAsset, level: number) {
    const value = await operation.build({ prepared, level, token, budget }, control);
    if (value.kind !== "Witness") throw Error("Expected character build");
    return value.value;
  }
  return { operation, token, prepare, build, budget, input };
}
