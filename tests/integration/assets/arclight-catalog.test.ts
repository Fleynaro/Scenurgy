import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { NoProvider } from "@scenurgy/asset-runtime";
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
  falconDesign,
  invisibleHand,
  millenniumFalcon,
  providenceDesign,
  starWarsManifest,
  starWarsManifest1_0,
  starWarsManifest1_1,
  starWarsManifest1_2,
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

/** @param catalog - Lock of the actual worker catalog.
 * @returns A fresh job with the original escort fixture's identity, seed and bounds for digest comparisons.
 */
async function shipRequest(catalog: string) {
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
    catalog,
    params: {},
    seed: parseWorldSeed(1729),
    feature: "fleet/escort",
    scope: { min: [-1600, -1600, -1600], max: [1600, 1600, 1600] } as const,
    reads: [],
    dependencyFingerprint: await canonicalHash([]),
    token,
    budget,
  };
  return { input, control };
}

const scope = { setting: starWarsSetting };
const arclight = "star-wars:arclightCruiser";
const providence = "star-wars:providenceCruiser";
const venator = "star-wars:venatorCruiser";
const cruisers = [arclight, providence, venator] as const;
const falcon = "star-wars:yt1300Freighter";

it("discovers all three cruiser designs and the named Invisible Hand within their setting", async () => {
  const { catalog, registry } = await install(starWarsManifest, atlasManifest);
  expect(registry.discover("cruiser", scope)).toMatchObject(
    cruisers.map((id) => ({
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

it("links the YT-1300 freighter separately from the Falcon subject and cruiser class", async () => {
  const { catalog, registry } = await install(atlasManifest, starWarsManifest);
  expect(catalog.packPin("star-wars")?.version).toBe("1.3.0");
  expect(millenniumFalcon).toBe("star-wars:millennium-falcon");
  expect(falconDesign).toBe("star-wars:yt-1300-v1");
  expect(registry.discover("freighter", scope)).toMatchObject([
    { availability: "Linked", symbol: { id: falcon, outputs: ["star-wars:Freighter"] } },
  ]);
  expect(typeof registry.open("star-wars:Freighter", falcon, scope).prepare).toBe("function");
  for (const alias of ["yt-1300", "YT-1300"])
    expect(catalog.resolve(alias, "design", scope, "")).toMatchObject({
      id: falconDesign,
      design: { type: "star-wars:Freighter", edition: "v1" },
    });
  for (const alias of ["millennium-falcon", "Millennium Falcon"])
    expect(catalog.resolve(alias, "subject", scope, "")).toMatchObject({
      id: millenniumFalcon,
      subject: { design: falconDesign },
    });
  expect(() => catalog.resolve(millenniumFalcon, "design", scope, "")).toThrow();
  expect(() => catalog.resolve(falconDesign, "subject", scope, "")).toThrow();
  expect(() => registry.open("cruiser", falcon, scope)).toThrow(NoProvider);
  expect(() => registry.open("freighter", providence, scope)).toThrow(NoProvider);
  const other = { setting: atlasSetting };
  expect(() => catalog.resolve(falconDesign, "design", other, "")).toThrow();
  expect(() => catalog.resolve(millenniumFalcon, "subject", other, "")).toThrow();
  expect(() => registry.open("star-wars:Freighter", falcon, other)).toThrow();
});

it("resolves actual part, material and attachment symbols for a custom YT-1300 in the pinned catalog", async () => {
  const { catalog, registry } = await install(starWarsManifest, atlasManifest);
  const { input, control } = await shipRequest(catalog.lock);
  // Direct measurements can be more precise than the centimetre step in the gallery.
  const params = {
    design: falconDesign,
    length: 32.147,
    dish: "rectangular",
    dishAngle: 53,
    weathering: 0,
    runningLights: false,
  };
  const prepared = await registry
    .open("freighter", falcon, scope)
    .prepare({ ...input, feature: "cargo/dispatch", seed: parseWorldSeed(6391), params }, control);
  if (prepared.kind !== "Witness") throw Error("Freighter preparation failed");
  expect(prepared.value).toMatchObject({ provider: falcon, parameters: params });
  const { parts, slots, attachments } = prepared.value.construction;
  for (const part of parts)
    expect(catalog.resolve(part.type, "type", scope, "").id).toBe(part.type);
  const bindings = new Set([
    ...slots.flatMap((slot) => [slot.appearance, slot.substance]),
    ...attachments.map((port) => port.contract),
  ]);
  expect(bindings).toContain("star-wars:lateralDock");
  for (const id of bindings) expect(catalog.resolve(id, "value", scope, "").id).toBe(id);
});

it.each([
  { manifest: starWarsManifest1_0, type: "cruiser", ids: [arclight] },
  { manifest: starWarsManifest1_1, type: "cruiser", ids: [arclight, venator] },
  { manifest: starWarsManifest1_2, type: "cruiser", ids: cruisers },
  { manifest: starWarsManifest, type: "cruiser", ids: cruisers },
  { manifest: starWarsManifest, type: "freighter", ids: [falcon] },
])(
  "leaves a foreign $type digest for version $manifest.version discoverable and unlinked",
  async ({ manifest, type, ids }) => {
    const alternate = {
      ...manifest,
      symbols: manifest.symbols.map((s) =>
        s.id === starWarsSetting ? { ...s, label: "Another edition" } : s,
      ),
    };
    const { registry } = await install(alternate);
    expect(registry.discover(type, scope)).toMatchObject(
      ids.map((id) => ({ availability: "Unlinked", symbol: { id } })),
    );
    for (const operation of ids)
      expect(() => registry.open(type, operation, scope)).toThrow(
        "Provider code is unavailable at its pinned manifest",
      );
  },
);

// Each digest was measured from the released edition with only that pack installed.
const arclightGeometry = "720b3ff8afd621cfed848e894edf5ea252c9413c12fc14c084411f7aead1e726";
const venatorGeometry = "da8bc41db80887338a0e8850361df6d1c7d449af4f45783f192e1e803a683af5";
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
        geometry: venatorGeometry,
      },
    ],
  },
  {
    manifest: starWarsManifest1_2,
    digest: "5e1ca85385f9d81da416d9645759cc3acdffb5c8f25bbbcce92bf22c5cf68003",
    ships: [
      {
        id: arclight,
        recipe: "142bf3148916cc3205bb5b8200b6b151b56723b6436df879332707b00866fca2",
        geometry: arclightGeometry,
      },
      {
        id: providence,
        recipe: "2adb7eb093cb54fb4812f0d485d50611cc663471fb80f857de202eef8f55d748",
        geometry: "a84fe574589066cd0b5f0a643521b9bf017c3d6c70511429e17c2564723b871a",
      },
      {
        id: venator,
        recipe: "7f6c60da865c29b0b22420e4a7faee3b46a80acbac4db513902775e9d5dd0d8b",
        geometry: venatorGeometry,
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
    if (ships.some((ship) => ship.id === providence))
      expect(catalog.resolve(invisibleHand, "subject", scope, "").subject?.design).toBe(
        providenceDesign,
      );
    else expect(() => catalog.resolve(invisibleHand, "subject", scope, "")).toThrow();
    expect(() => catalog.resolve(millenniumFalcon, "subject", scope, "")).toThrow();
    expect(() => catalog.resolve(falconDesign, "design", scope, "")).toThrow();
    expect(() => registry.discover("freighter", scope)).toThrow();
    expect(() => registry.open("freighter", falcon, scope)).toThrow();
    const { input, control } = await shipRequest(catalog.lock);
    const { token, budget } = input;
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
