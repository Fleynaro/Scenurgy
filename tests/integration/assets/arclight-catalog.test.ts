import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { atlasManifest, atlasSetting } from "@scenurgy/atlas-pack";
import {
  canonicalHash,
  canonicalJson,
  parseDurableId,
  parseLocalId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import type { PackPin } from "@scenurgy/contracts";
import {
  arclightDesign,
  starWarsManifest,
  starWarsManifest1_0,
  starWarsSetting,
  venatorDesign,
} from "@scenurgy/star-wars-pack";
import { linkWorkerAssetRegistry } from "../../../apps/client/assets/committed/worker-asset-registry";
import { loadWorkerCatalog } from "../../../apps/client/compute/logic/logic-input";

/** @param packs - Selected manifest data. @returns The live worker catalog and its digest-checked executable registry. */
async function install(...packs: readonly Pick<PackPin, "namespace" | "version">[]) {
  const manifests = await Promise.all(
    packs.map(async (m) => ({
      pin: { namespace: m.namespace, version: m.version, digest: await canonicalHash(m) },
      text: canonicalJson(m),
    })),
  );
  const signal = new AbortController().signal;
  const catalog = await loadWorkerCatalog(manifests, signal);
  return { catalog, registry: await linkWorkerAssetRegistry(catalog, signal) };
}

const scope = { setting: starWarsSetting };
const operations = ["star-wars:arclightCruiser", "star-wars:venatorCruiser"] as const;

it("discovers both cruiser designs and operations only within the installed Star Wars setting", async () => {
  const { catalog, registry } = await install(starWarsManifest, atlasManifest);
  expect(registry.discover("cruiser", scope)).toMatchObject(
    operations.map((id) => ({
      availability: "Linked",
      symbol: { id, outputs: ["star-wars:Cruiser"] },
    })),
  );
  for (const [alias, design, operation] of [
    ["arclight", arclightDesign, operations[0]],
    ["venator", venatorDesign, operations[1]],
  ] as const) {
    expect(catalog.resolve(alias, "design", scope, "")).toMatchObject({
      id: design,
      design: { type: "star-wars:Cruiser", edition: "v1" },
    });
    expect(typeof registry.open("cruiser", operation, scope).build).toBe("function");
    expect(() => catalog.resolve(design, "design", { setting: atlasSetting }, "")).toThrow();
    expect(() =>
      registry.open("star-wars:Cruiser", operation, { setting: atlasSetting }),
    ).toThrow();
  }
});

it.each([starWarsManifest1_0, starWarsManifest])(
  "leaves a foreign digest for version $version discoverable and unlinked",
  async (original) => {
    const alternate = {
      ...original,
      symbols: original.symbols.map((s) =>
        s.id === starWarsSetting ? { ...s, label: "Another edition" } : s,
      ),
    };
    const { registry } = await install(alternate);
    const ids = original === starWarsManifest1_0 ? [operations[0]] : operations;
    expect(registry.discover("cruiser", scope)).toMatchObject(
      ids.map((id) => ({ availability: "Unlinked", symbol: { id } })),
    );
    for (const operation of ids)
      expect(() => registry.open("cruiser", operation, scope)).toThrow(
        "Provider code is unavailable at its pinned manifest",
      );
  },
);

it("reopens a retained Arclight v1 recipe and reproduces its original surface ranges and geometry", async () => {
  // Digests were captured from the released 1.0.0 implementation with this input and only that pack installed.
  const { catalog, registry } = await install(starWarsManifest1_0);
  expect(catalog.packPin("star-wars")?.digest).toBe(
    "78c14938d801da0a3639242bea6022daf3ad8c77af9552c997584ce35e62985a",
  );
  expect(registry.discover("cruiser", scope)).toMatchObject([
    { availability: "Linked", symbol: { id: operations[0] } },
  ]);
  expect(() => catalog.resolve("venator", "design", scope, "")).toThrow();
  expect(() => registry.open("cruiser", operations[1], scope)).toThrow();
  const operation = registry.open("cruiser", operations[0], scope);
  const frame = parseDurableId("fixture:space", "");
  const token = {
    world: frame,
    timeline: frame,
    session: frame,
    revision: 0,
    writerEpoch: 1,
    branch: parseLocalId("root", ""),
    job: parseLocalId("cruiser", ""),
  };
  const budget = { bytes: 8 * 1024 * 1024, triangles: 50000, work: 128 };
  const control = { signal: new AbortController().signal };
  const prepared = await operation.prepare(
    {
      frame,
      catalog: catalog.lock,
      params: {},
      seed: parseWorldSeed(1729),
      feature: "fleet/escort",
      scope: { min: [-1600, -1600, -1600], max: [1600, 1600, 1600] },
      reads: [],
      dependencyFingerprint: await canonicalHash([]),
      token,
      budget,
    },
    control,
  );
  if (prepared.kind !== "Witness") throw Error("Legacy preparation failed");
  expect(prepared.value.digest).toBe(
    "9aef69d68ba61b7310b67be8187912239299a5058ff2f3c471e2ea283e3e214b",
  );

  const restored = (await install(starWarsManifest1_0)).registry.open(
    "cruiser",
    operations[0],
    scope,
  );
  const built = await restored.build(
    { prepared: structuredClone(prepared.value), level: 2, token, budget },
    control,
  );
  if (built.kind !== "Witness") throw Error("Legacy rematerialization failed");
  const digest = createHash("sha256");
  for (const batch of built.value.geometry) {
    digest.update(canonicalJson(batch.surfaces));
    for (const stream of [batch.positions, batch.normals, batch.indices])
      digest.update(new Uint8Array(stream.buffer, stream.byteOffset, stream.byteLength));
  }
  expect(digest.digest("hex")).toBe(
    "720b3ff8afd621cfed848e894edf5ea252c9413c12fc14c084411f7aead1e726",
  );
});

it("loads an asynchronous registration only after a digest match and fences cancellation during loading", async () => {
  const alternate = {
    ...starWarsManifest,
    symbols: starWarsManifest.symbols.map((s) =>
      s.id === starWarsSetting ? { ...s, label: "Unverified setting" } : s,
    ),
  };
  const foreign = await install(alternate);
  const current = await install(starWarsManifest);
  const controller = new AbortController();
  let calls = 0;
  const delayed = {
    current: {
      manifest: starWarsManifest,
      link: async () => {
        calls++;
        await Promise.resolve();
        controller.abort(new Error("Expired lease"));
        return [];
      },
    },
  };
  await linkWorkerAssetRegistry(foreign.catalog, controller.signal, [delayed]);
  expect(calls).toBe(0);
  await expect(
    linkWorkerAssetRegistry(current.catalog, controller.signal, [delayed]),
  ).rejects.toThrow("Expired lease");
  expect(calls).toBe(1);
});
