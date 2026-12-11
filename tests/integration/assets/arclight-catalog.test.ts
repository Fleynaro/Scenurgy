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
  invisibleHand,
  providenceDesign,
  starWarsManifest,
  starWarsManifest1_0,
  starWarsManifest1_1,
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
const arclight = "star-wars:arclightCruiser";
const providence = "star-wars:providenceCruiser";
const venator = "star-wars:venatorCruiser";
const operations = [arclight, providence, venator] as const;

it("discovers all three cruiser designs and the named Invisible Hand within their setting", async () => {
  const { catalog, registry } = await install(starWarsManifest, atlasManifest);
  expect(registry.discover("cruiser", scope)).toMatchObject(
    operations.map((id) => ({
      availability: "Linked",
      symbol: { id, outputs: ["star-wars:Cruiser"] },
    })),
  );
  for (const [alias, design, operation] of [
    ["arclight", arclightDesign, arclight],
    ["providence", providenceDesign, providence],
    ["venator", venatorDesign, venator],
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
  expect(catalog.resolve("Invisible Hand", "subject", scope, "")).toMatchObject({
    id: invisibleHand,
    subject: { design: providenceDesign },
  });
  expect(() => catalog.resolve(invisibleHand, "design", scope, "")).toThrow();
  expect(() => catalog.resolve(providenceDesign, "subject", scope, "")).toThrow();
  expect(() => catalog.resolve(invisibleHand, "subject", { setting: atlasSetting }, "")).toThrow();
});

it.each([
  { manifest: starWarsManifest1_0, ids: [arclight] },
  { manifest: starWarsManifest1_1, ids: [arclight, venator] },
  { manifest: starWarsManifest, ids: operations },
])(
  "leaves a foreign digest for version $manifest.version discoverable and unlinked",
  async ({ manifest, ids }) => {
    const alternate = {
      ...manifest,
      symbols: manifest.symbols.map((s) =>
        s.id === starWarsSetting ? { ...s, label: "Another edition" } : s,
      ),
    };
    const { registry } = await install(alternate);
    expect(registry.discover("cruiser", scope)).toMatchObject(
      ids.map((id) => ({ availability: "Unlinked", symbol: { id } })),
    );
    for (const operation of ids)
      expect(() => registry.open("cruiser", operation, scope)).toThrow(
        "Provider code is unavailable at its pinned manifest",
      );
  },
);

// Each digest was measured from the released edition with only that pack installed.
const arclightGeometry = "720b3ff8afd621cfed848e894edf5ea252c9413c12fc14c084411f7aead1e726";
const retained = [
  {
    manifest: starWarsManifest1_0,
    digest: "78c14938d801da0a3639242bea6022daf3ad8c77af9552c997584ce35e62985a",
    ships: [
      {
        id: arclight,
        recipe: "9aef69d68ba61b7310b67be8187912239299a5058ff2f3c471e2ea283e3e214b",
        geometry: arclightGeometry,
      },
    ],
  },
  {
    manifest: starWarsManifest1_1,
    digest: "f5e83d4d8803ffb104c7a7a9ad4e429a315007a2fd17c0e6264c7daa109a73d5",
    ships: [
      {
        id: arclight,
        recipe: "bb55210f94146ca37402d97e543be9991a5a02e5ff9289078e9eaf1248035bbb",
        geometry: arclightGeometry,
      },
      {
        id: venator,
        recipe: "bcd2a406914e5a35ce3ec9a25c00d5b83ae053fcf32ecd4bfcda1c5135c368aa",
        geometry: "da8bc41db80887338a0e8850361df6d1c7d449af4f45783f192e1e803a683af5",
      },
    ],
  },
] as const;

it.each(retained)(
  "reopens exact $manifest.version recipes and reproduces their LOD 2 buffers",
  async ({ manifest, digest, ships }) => {
    const { catalog, registry } = await install(manifest);
    expect(catalog.packPin("star-wars")?.digest).toBe(digest);
    expect(registry.discover("cruiser", scope)).toMatchObject(
      ships.map(({ id }) => ({ availability: "Linked", symbol: { id } })),
    );
    for (const [alias, id] of [
      ["venator", venator],
      ["providence", providence],
    ] as const)
      if (!ships.some((ship) => ship.id === id)) {
        expect(() => catalog.resolve(alias, "design", scope, "")).toThrow();
        expect(() => registry.open("cruiser", id, scope)).toThrow();
      }
    expect(() => catalog.resolve(invisibleHand, "subject", scope, "")).toThrow();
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
    const input = {
      frame,
      catalog: catalog.lock,
      params: {},
      seed: parseWorldSeed(1729),
      feature: "fleet/escort",
      scope: { min: [-1600, -1600, -1600], max: [1600, 1600, 1600] } as const,
      reads: [],
      dependencyFingerprint: await canonicalHash([]),
      token,
      budget,
    };
    const restored = (await install(manifest)).registry;
    for (const ship of ships) {
      const prepared = await registry.open("cruiser", ship.id, scope).prepare(input, control);
      if (prepared.kind !== "Witness") throw Error("Legacy preparation failed");
      expect(prepared.value.digest).toBe(ship.recipe);

      const built = await restored
        .open("cruiser", ship.id, scope)
        .build({ prepared: structuredClone(prepared.value), level: 2, token, budget }, control);
      if (built.kind !== "Witness") throw Error("Legacy rematerialization failed");
      const hash = createHash("sha256");
      for (const batch of built.value.geometry) {
        hash.update(canonicalJson(batch.surfaces));
        for (const stream of [batch.positions, batch.normals, batch.indices])
          hash.update(new Uint8Array(stream.buffer, stream.byteOffset, stream.byteLength));
      }
      expect(hash.digest("hex")).toBe(ship.geometry);
    }
  },
);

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
