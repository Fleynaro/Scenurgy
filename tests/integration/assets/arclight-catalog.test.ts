import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { NoProvider } from "@scenurgy/asset-runtime";
import type { AssetConstruction, ProviderData } from "@scenurgy/asset-sdk";
import {
  canonicalHash,
  canonicalJson,
  ContractFault,
  parseDurableId,
  parseLocalId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import type { Catalog, PackPin } from "@scenurgy/contracts";
import {
  arclightDesign,
  deathStar,
  deathStarDesign,
  decodeImperialParameters,
  decodeMunificentParameters,
  falconDesign,
  imperialDesign,
  imperialProvider,
  invisibleHand,
  laatDesign,
  laatProvider,
  millenniumFalcon,
  munificentDefaults,
  munificentDesign,
  providenceDesign,
  starWarsManifest,
  starWarsManifest1_0,
  starWarsManifest1_1,
  starWarsManifest1_2,
  starWarsManifest1_3,
  starWarsManifest1_4,
  starWarsManifest1_5,
  starWarsManifest1_6,
  starWarsManifest1_7,
  starWarsManifest1_10,
  starWarsManifest1_11,
  starWarsManifest1_12,
  starWarsManifest1_13,
  starWarsManifest1_14,
  starWarsManifest1_15,
  starWarsManifest1_16,
  starWarsSetting,
  venatorDesign,
} from "@scenurgy/star-wars-pack";
import { walkInConsoleSymbols } from "@scenurgy/star-wars-pack/props/invisible-hand/walk-in-console";
import { linkWorkerAssetRegistry } from "../../../apps/client/assets/committed/worker-asset-registry";
import { loadWorkerCatalog } from "../../../apps/client/assets/committed/worker-catalog";

/** Independent non-Star-Wars setting without a physical provider. */
const foreignSetting = "foreign:fixture";
const foreignManifest = {
  schemaVersion: 1,
  namespace: "foreign",
  version: "1.0.0",
  dependencies: [],
  symbols: [{ id: foreignSetting, kind: "setting", label: "Independent fixture setting" }],
} as const;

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
 * @param extent - Half the side of the job's local cube in metres. A station needs a larger scope.
 * @returns A fresh job with the original escort fixture's identity, seed and bounds for digest comparisons.
 */
async function shipRequest(catalog: string, extent = 1600) {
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
    scope: { min: [-extent, -extent, -extent], max: [extent, extent, extent] } as const,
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
const earlierCruisers = [arclight, providence, venator] as const;
const cruisers = [arclight, imperialProvider, providence, venator] as const;
const station = "star-wars:deathStarStation";
const falcon = "star-wars:yt1300Freighter";
const munificent = "star-wars:munificentFrigate";

/**
 * @param catalog - Worker-verified vocabulary, including unrelated settings.
 * @param construction - Bindings actually emitted by the selected provider.
 * @returns Resolved finish, substance and port IDs for design-specific assertions.
 */
function checkConstructionSymbols(catalog: Catalog, construction: AssetConstruction) {
  const { parts, slots, attachments } = construction;
  for (const part of parts)
    expect(catalog.resolve(part.type, "type", scope, "").id).toBe(part.type);
  const bindings = new Set([
    ...slots.flatMap((slot) => [slot.appearance, slot.substance]),
    ...attachments.map((port) => port.contract),
  ]);
  for (const id of bindings) expect(catalog.resolve(id, "value", scope, "").id).toBe(id);
  return bindings;
}

it("discovers four cruiser designs and the named Invisible Hand within their setting", async () => {
  const { catalog, registry } = await install(starWarsManifest, foreignManifest);
  expect(registry.discover("cruiser", scope)).toMatchObject(
    cruisers.map((id) => ({
      availability: "Linked",
      symbol: { id, outputs: ["star-wars:Cruiser"] },
    })),
  );
  for (const [alias, design, operation] of [
    ["arclight", arclightDesign, arclight],
    ["imperial", imperialDesign, imperialProvider],
    ["providence", providenceDesign, providence],
    ["venator", venatorDesign, venator],
  ] as const) {
    expect(catalog.resolve(alias, "design", scope, "")).toMatchObject({
      id: design,
      design: { type: "star-wars:Cruiser", edition: "v1" },
    });
    expect(typeof registry.open("cruiser", operation, scope).build).toBe("function");
    expect(() => catalog.resolve(design, "design", { setting: foreignSetting }, "")).toThrow();
    expect(() =>
      registry.open("star-wars:Cruiser", operation, { setting: foreignSetting }),
    ).toThrow();
  }
  expect(catalog.resolve("Invisible Hand", "subject", scope, "")).toMatchObject({
    id: invisibleHand,
    subject: { design: providenceDesign },
  });
  expect(() => catalog.resolve(invisibleHand, "design", scope, "")).toThrow();
  expect(() => catalog.resolve(providenceDesign, "subject", scope, "")).toThrow();
  expect(() =>
    catalog.resolve(invisibleHand, "subject", { setting: foreignSetting }, ""),
  ).toThrow();
});

it("binds the Imperial class to the cruiser operation and rejects a Venator pin", async () => {
  const { catalog, registry } = await install(foreignManifest, starWarsManifest);
  expect(catalog.packPin("star-wars")?.version).toBe(starWarsManifest.version);
  expect(imperialDesign).toBe("star-wars:imperial-v1");
  expect(imperialProvider).toBe("star-wars:imperialCruiser");
  for (const name of ["Imperial Star Destroyer", "imperial-star-destroyer", imperialDesign]) {
    expect(catalog.resolve(name, "design", scope, "")).toMatchObject({
      id: imperialDesign,
      design: { type: "star-wars:Cruiser", edition: "v1" },
    });
    expect(() => catalog.resolve(name, "subject", scope, "")).toThrow();
  }
  for (const type of ["freighter", "gunship", "battle station", "frigate"])
    expect(() => registry.open(type, imperialProvider, scope)).toThrow(NoProvider);
  const { input, control } = await shipRequest(catalog.lock);
  const operation = registry.open("cruiser", imperialProvider, scope);
  await expect(
    operation.prepare({ ...input, params: { design: venatorDesign } }, control),
  ).rejects.toMatchObject({ code: "InvalidRequirement" });
  await expect(
    registry
      .open("cruiser", venator, scope)
      .prepare({ ...input, params: { design: imperialDesign } }, control),
  ).rejects.toMatchObject({ code: "InvalidRequirement" });

  // Independent fleet member with sparse pins. Both zero and false must survive defaulting.
  const params = { length: 1379, hangarOpen: 0, engineGlow: false };
  const prepared = await operation.prepare(
    { ...input, params, feature: "convoy/flagship", seed: parseWorldSeed(35278) },
    control,
  );
  if (prepared.kind !== "Witness") throw Error("Imperial cruiser preparation failed");
  expect(prepared.value).toMatchObject({
    provider: imperialProvider,
    parameters: { ...params, design: imperialDesign, panelDensity: 85, runningLights: true },
  });
  expect(checkConstructionSymbols(catalog, prepared.value.construction)).toContain(
    "star-wars:ventralDock",
  );
});

it("accepts discrete Imperial settings and refuses malformed pins before construction", async () => {
  const { catalog, registry } = await install(starWarsManifest);
  const { input, control } = await shipRequest(catalog.lock);
  const operation = registry.open("cruiser", imperialProvider, scope);
  // Cover each whole metre. A stride of 37 is coprime to the 101 percentage
  // values, so density visits every setting in a different order from door travel.
  // Switch periods of two and five give all four light states in ten lengths.
  for (let length = 800; length <= 2400; length++) {
    const params = {
      length,
      hangarOpen: length % 101,
      panelDensity: (length * 37) % 101,
      engineGlow: length % 2 === 0,
      runningLights: length % 5 === 0,
    };
    expect(decodeImperialParameters(params)).toEqual({ ...params, design: imperialDesign });
  }
  expect(() => decodeImperialParameters(new Date(0))).toThrow(ContractFault);
  // A slash in one unknown field must still address exactly one JSON Pointer segment.
  try {
    decodeImperialParameters({ "x/~": 1 });
    throw new Error("Accepted an unknown Imperial parameter");
  } catch (error) {
    expect(error).toBeInstanceOf(ContractFault);
    expect(error).toMatchObject({ path: "/star-destroyer/x~1~0" });
  }
  // A missing field has a default, but an explicit undefined cannot travel in a saved recipe.
  expect(() => decodeImperialParameters({ hangarOpen: undefined })).toThrow(ContractFault);
  const invalid: ProviderData[] = [
    null,
    [],
    "imperial",
    { design: null },
    { length: 799 },
    { length: 2401 },
    { length: 1600.5 },
    { length: "1600" },
    { hangarOpen: -1 },
    { hangarOpen: 101 },
    { hangarOpen: 12.5 },
    { panelDensity: -1 },
    { panelDensity: 101 },
    { panelDensity: 0.25 },
    { engineGlow: 100 },
    { runningLights: null },
    { bayOpening: 50 },
  ];
  for (const params of invalid)
    await expect(operation.prepare({ ...input, params }, control)).rejects.toMatchObject({
      code: "InvalidRequirement",
    });
});

it("links the YT-1300 freighter separately from the Falcon subject and cruiser class", async () => {
  const { catalog, registry } = await install(foreignManifest, starWarsManifest);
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
  const other = { setting: foreignSetting };
  expect(() => catalog.resolve(falconDesign, "design", other, "")).toThrow();
  expect(() => catalog.resolve(millenniumFalcon, "subject", other, "")).toThrow();
  expect(() => registry.open("star-wars:Freighter", falcon, other)).toThrow();
});

it("resolves actual part, material and attachment symbols for a custom YT-1300 in the pinned catalog", async () => {
  const { catalog, registry } = await install(starWarsManifest, foreignManifest);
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
  expect(checkConstructionSymbols(catalog, prepared.value.construction)).toContain(
    "star-wars:lateralDock",
  );
});

it("resolves the Death Star as a named station independently of ship and Atlas offers", async () => {
  const { catalog, registry } = await install(foreignManifest, starWarsManifest);
  const type = "star-wars:BattleStation";
  expect(catalog.resolve("battle station", "type", scope, "").id).toBe(type);
  expect(deathStarDesign).toBe("star-wars:death-star-v1");
  expect(catalog.resolve("death-star-station", "design", scope, "")).toMatchObject({
    id: deathStarDesign,
    design: { type, edition: "v1" },
  });
  expect(deathStar).toBe("star-wars:death-star");
  for (const name of ["Death Star", "death-star", deathStar])
    expect(catalog.resolve(name, "subject", scope, "")).toMatchObject({
      id: deathStar,
      subject: { design: deathStarDesign },
    });
  expect(registry.discover("battle station", scope)).toMatchObject([
    { availability: "Linked", symbol: { id: station, outputs: [type] } },
  ]);
  expect(typeof registry.open(type, station, scope).build).toBe("function");
  expect(() => registry.open("cruiser", station, scope)).toThrow(NoProvider);
  expect(() => registry.open(type, providence, scope)).toThrow(NoProvider);
  expect(() => registry.open("freighter", station, scope)).toThrow(NoProvider);
  expect(() => registry.open(type, falcon, scope)).toThrow(NoProvider);
  expect(() => catalog.resolve(deathStar, "design", scope, "")).toThrow();
  expect(() => catalog.resolve(deathStarDesign, "subject", scope, "")).toThrow();
  const outside = { setting: foreignSetting };
  expect(() => catalog.resolve(deathStar, "subject", outside, "")).toThrow();
  expect(() => catalog.resolve(deathStarDesign, "design", outside, "")).toThrow();
  expect(() => registry.open(type, station, outside)).toThrow();
});

it("discovers the LAAT/i design and opens its gunship operation in the Star Wars setting", async () => {
  const { catalog, registry } = await install(starWarsManifest, foreignManifest);
  for (const alias of ["laat/i", "LAAT/i", "Republic Gunship LAAT/i"]) {
    expect(catalog.resolve(alias, "design", scope, "")).toMatchObject({
      id: laatDesign,
      design: { type: "star-wars:Gunship", edition: "v1" },
    });
  }
  expect(registry.discover("gunship", scope)).toMatchObject([
    { availability: "Linked", symbol: { id: laatProvider, outputs: ["star-wars:Gunship"] } },
  ]);
  expect(typeof registry.open("gunship", laatProvider, scope).prepare).toBe("function");
  expect(() => registry.open("cruiser", laatProvider, scope)).toThrow(NoProvider);
  expect(() => registry.open("gunship", arclight, scope)).toThrow(NoProvider);
  expect(() => registry.open("freighter", laatProvider, scope)).toThrow(NoProvider);
  expect(() => registry.open("gunship", falcon, scope)).toThrow(NoProvider);
  expect(() => registry.open("battle station", laatProvider, scope)).toThrow(NoProvider);
  expect(() => registry.open("gunship", station, scope)).toThrow(NoProvider);
  expect(() => catalog.resolve(laatDesign, "subject", scope, "")).toThrow();
  expect(() => catalog.resolve(laatDesign, "design", { setting: foreignSetting }, "")).toThrow();
  expect(() =>
    registry.open("star-wars:Gunship", laatProvider, { setting: foreignSetting }),
  ).toThrow();
});

it("offers a repeatable Munificent class only for frigates in the Star Wars setting", async () => {
  const { catalog, registry } = await install(starWarsManifest, foreignManifest);
  expect(catalog.packPin("star-wars")?.version).toBe(starWarsManifest.version);
  const type = "star-wars:Frigate";
  expect(catalog.resolve("frigate", "type", scope, "").id).toBe(type);
  expect(munificentDesign).toBe("star-wars:munificent-v1");
  for (const name of [
    "munificent",
    "Munificent",
    "Munificent-class star frigate",
    munificentDesign,
  ]) {
    expect(catalog.resolve(name, "design", scope, "")).toMatchObject({
      id: munificentDesign,
      design: { type, edition: "v1" },
    });
    expect(() => catalog.resolve(name, "subject", scope, "")).toThrow();
  }
  expect(registry.discover("frigate", scope)).toMatchObject([
    { availability: "Linked", symbol: { id: munificent, outputs: [type] } },
  ]);
  // The same setting may offer several unrelated vehicles. A concrete type
  // constraint must hold in both directions, independent of the display name.
  for (const [other, operation] of [
    ["cruiser", venator],
    ["cruiser", imperialProvider],
    ["freighter", falcon],
    ["battle station", station],
    ["gunship", laatProvider],
  ] as const) {
    expect(() => registry.open(other, munificent, scope)).toThrow(NoProvider);
    expect(() => registry.open(type, operation, scope)).toThrow(NoProvider);
  }
  const outside = { setting: foreignSetting };
  expect(() => catalog.resolve(munificentDesign, "design", outside, "")).toThrow();
  expect(() => registry.open(type, munificent, outside)).toThrow();
});

it("distinguishes omitted Munificent controls from explicit invalid values", () => {
  // The direct pack codec is also callable before JSON transport, which would
  // otherwise drop undefined and convert non-finite measurements to null.
  expect(decodeMunificentParameters({})).toEqual({
    ...munificentDefaults,
    design: munificentDesign,
  });
  for (const input of [
    null,
    [],
    new Date(0),
    825,
    { engineGlow: undefined },
    { weathering: null },
    { wingSpan: NaN },
    { finHeight: Infinity },
    { length: "825" },
    { livery: "republic" },
    { insignia: 0 },
    { runningLights: "false" },
    { toString: true },
    { design: undefined },
  ])
    expect(() => decodeMunificentParameters(input)).toThrow(ContractFault);
});

it("preserves a sparse frigate assignment and resolves its actual construction symbols", async () => {
  const { catalog, registry } = await install(foreignManifest, starWarsManifest);
  const { input, control } = await shipRequest(catalog.lock);
  // A fractional survey with a narrow span and tall fins is deliberately
  // outside the gallery examples. A repeatable class needs no named subject.
  const params = {
    length: 741.375,
    wingSpan: 73.5,
    finHeight: 118.25,
    livery: "banking",
    insignia: false,
    engineGlow: 0,
  };
  const operation = registry.open("star-wars:Frigate", munificent, scope);
  const prepared = await operation.prepare(
    { ...input, feature: "outpost/relief", seed: parseWorldSeed(8731), params },
    control,
  );
  if (prepared.kind !== "Witness") throw Error("Frigate preparation failed");
  expect(prepared.value).toMatchObject({
    provider: munificent,
    parameters: { ...params, design: munificentDesign, beam: 100, runningLights: true },
  });
  const { parts } = prepared.value.construction;
  expect(parts.map((part) => part.type)).toContain("star-wars:FrigateCarapace");
  expect(checkConstructionSymbols(catalog, prepared.value.construction)).toContain(
    "star-wars:mun-banking",
  );
  await expect(
    operation.prepare({ ...input, params: { ...params, design: falconDesign } }, control),
  ).rejects.toMatchObject({ code: "InvalidRequirement", path: "/munificent/design" });
  await expect(
    operation.prepare({ ...input, params: { "wing/span~": 90 } }, control),
  ).rejects.toMatchObject({ code: "InvalidRequirement", path: "/munificent/wing~1span~0" });
});

it.each([
  { manifest: starWarsManifest1_0, type: "cruiser", ids: [arclight] },
  { manifest: starWarsManifest1_1, type: "cruiser", ids: [arclight, venator] },
  { manifest: starWarsManifest1_2, type: "cruiser", ids: earlierCruisers },
  { manifest: starWarsManifest1_3, type: "cruiser", ids: earlierCruisers },
  { manifest: starWarsManifest1_3, type: "freighter", ids: [falcon] },
  { manifest: starWarsManifest1_4, type: "battle station", ids: [station] },
  { manifest: starWarsManifest1_4, type: "cruiser", ids: earlierCruisers },
  { manifest: starWarsManifest1_4, type: "freighter", ids: [falcon] },
  { manifest: starWarsManifest1_5, type: "battle station", ids: [station] },
  { manifest: starWarsManifest1_5, type: "cruiser", ids: earlierCruisers },
  { manifest: starWarsManifest1_5, type: "freighter", ids: [falcon] },
  { manifest: starWarsManifest1_5, type: "gunship", ids: [laatProvider] },
  { manifest: starWarsManifest1_6, type: "frigate", ids: [munificent] },
  { manifest: starWarsManifest1_6, type: "battle station", ids: [station] },
  { manifest: starWarsManifest1_6, type: "cruiser", ids: earlierCruisers },
  { manifest: starWarsManifest1_6, type: "freighter", ids: [falcon] },
  { manifest: starWarsManifest1_6, type: "gunship", ids: [laatProvider] },
  { manifest: starWarsManifest, type: "frigate", ids: [munificent] },
  { manifest: starWarsManifest, type: "battle station", ids: [station] },
  { manifest: starWarsManifest, type: "cruiser", ids: cruisers },
  { manifest: starWarsManifest, type: "freighter", ids: [falcon] },
  { manifest: starWarsManifest, type: "gunship", ids: [laatProvider] },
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
const providenceGeometry = "a84fe574589066cd0b5f0a643521b9bf017c3d6c70511429e17c2564723b871a";
const falconGeometry = "d8f344f83228c074892c92dd69c80f0d8732e15f896d163c80e7626c03ac9af7";
const stationGeometry = "0f677e65e99ce7ea39836c1d53c49f5fcc41cc19dfc461285a26c7f58e79d6c8";
const laatGeometry = "4727419bcc7702355fcb8cf5b027c209a533319a0c290fc0a1152744699f0cc3";
const retained = [
  {
    manifest: starWarsManifest1_0,
    digest: "78c14938d801da0a3639242bea6022daf3ad8c77af9552c997584ce35e62985a",
    assets: [
      {
        id: arclight,
        type: "cruiser",
        recipe: "9aef69d68ba61b7310b67be8187912239299a5058ff2f3c471e2ea283e3e214b",
        geometry: arclightGeometry,
      },
    ],
  },
  {
    manifest: starWarsManifest1_1,
    digest: "f5e83d4d8803ffb104c7a7a9ad4e429a315007a2fd17c0e6264c7daa109a73d5",
    assets: [
      {
        id: arclight,
        type: "cruiser",
        recipe: "bb55210f94146ca37402d97e543be9991a5a02e5ff9289078e9eaf1248035bbb",
        geometry: arclightGeometry,
      },
      {
        id: venator,
        type: "cruiser",
        recipe: "bcd2a406914e5a35ce3ec9a25c00d5b83ae053fcf32ecd4bfcda1c5135c368aa",
        geometry: venatorGeometry,
      },
    ],
  },
  {
    manifest: starWarsManifest1_2,
    digest: "5e1ca85385f9d81da416d9645759cc3acdffb5c8f25bbbcce92bf22c5cf68003",
    assets: [
      {
        id: arclight,
        type: "cruiser",
        recipe: "142bf3148916cc3205bb5b8200b6b151b56723b6436df879332707b00866fca2",
        geometry: arclightGeometry,
      },
      {
        id: providence,
        type: "cruiser",
        recipe: "2adb7eb093cb54fb4812f0d485d50611cc663471fb80f857de202eef8f55d748",
        geometry: providenceGeometry,
      },
      {
        id: venator,
        type: "cruiser",
        recipe: "7f6c60da865c29b0b22420e4a7faee3b46a80acbac4db513902775e9d5dd0d8b",
        geometry: venatorGeometry,
      },
    ],
  },
  {
    manifest: starWarsManifest1_3,
    digest: "6308c88f44406a0edc78d6261309da0d81c261422d9930426dd5ee06f77edaf7",
    assets: [
      {
        id: arclight,
        type: "cruiser",
        recipe: "4454ec86e0032963f2170baf03d5fce80a27e96f59286cb425a8af663fcd85c3",
        geometry: arclightGeometry,
      },
      {
        id: providence,
        type: "cruiser",
        recipe: "0baeb4648babaa7f8260b91f761fc0549a69ed8765dcc99e262f364b8e9d8653",
        geometry: providenceGeometry,
      },
      {
        id: venator,
        type: "cruiser",
        recipe: "17cda7ead907acb8220dc7af877df0e0a5db58a60c10ab92a5074a78e26f0e2a",
        geometry: venatorGeometry,
      },
      {
        id: falcon,
        type: "freighter",
        recipe: "7029ebc3a878a70bd509953a73916e4c4e005f3d25d0b3c4ab2e9b3b8010fd5e",
        geometry: falconGeometry,
      },
    ],
  },
  {
    manifest: starWarsManifest1_4,
    digest: "e4768d7e50f4a000b67f5f67c08fdc1ab7d3aa2e1568847a1db931cb40101bcd",
    assets: [
      {
        id: arclight,
        type: "cruiser",
        recipe: "0fae61a35affebb9113fc6da3a3ad5144b95d077dcfbf4d68710c3866b2ddb6b",
        geometry: arclightGeometry,
      },
      {
        id: providence,
        type: "cruiser",
        recipe: "12da407cecbe1ccde6ee9b86a872751e1fa0b1af9040bf2141e7273adce1ccbe",
        geometry: providenceGeometry,
      },
      {
        id: venator,
        type: "cruiser",
        recipe: "2769a34672af43c4ba4e8554bf18a293c693c13e0968bcfd1e5a8feeb3764ea9",
        geometry: venatorGeometry,
      },
      {
        id: falcon,
        type: "freighter",
        recipe: "eda28f3ed1d87f86dd3b6b5b5a126b70c468b1fefca005da93b3dd5aaa210d10",
        geometry: falconGeometry,
      },
      {
        id: station,
        type: "battle station",
        recipe: "44ee9ed9aafc57ad26e28805223d79c0dc65db4a077d938d908bfc41c5d3c4fa",
        geometry: stationGeometry,
      },
    ],
  },
  {
    // Captured with the released e0097d1 catalog. Even unchanged meshes need
    // separate recipe hashes because every recipe carries its installation lock.
    manifest: starWarsManifest1_5,
    digest: "2a3a3b4a0e40e914f2a90f641b53119d6f28e830086a19b31526bd675c29576b",
    assets: [
      {
        id: arclight,
        type: "cruiser",
        recipe: "6d1bda9b23d7f969d431c1910503a8986ad51575da777e10b3359fdb8e37e0a9",
        geometry: arclightGeometry,
      },
      {
        id: providence,
        type: "cruiser",
        recipe: "f553004e1098cf8d315deccff0373339542b7e9b70c1e9d6380b1f9089fd9eea",
        geometry: providenceGeometry,
      },
      {
        id: venator,
        type: "cruiser",
        recipe: "507bf3814ea67a61236ab4f227906282b811d31f975c48f026954b4ee903fb42",
        geometry: venatorGeometry,
      },
      {
        id: falcon,
        type: "freighter",
        recipe: "c09d1b2d7f8ec618a5a82c1b5a3e56506b6c281c9ae74f15a126c4c8212fb1bc",
        geometry: falconGeometry,
      },
      {
        id: station,
        type: "battle station",
        recipe: "a26526e5720ede23cfcbae5e0a7b275909bd8b0f1f05e15e686d7f84cd5953ac",
        geometry: stationGeometry,
      },
      {
        id: laatProvider,
        type: "gunship",
        recipe: "b3884d9802071b0f6bd01bba2f0ac470a9867cb9c8ccb0efd140a8f66ad94abe",
        geometry: laatGeometry,
      },
    ],
  },
  {
    // Captured with the released 70257c1 catalog. Even unchanged meshes need
    // separate recipe hashes because every recipe carries its installation lock.
    manifest: starWarsManifest1_6,
    digest: "39689fecc09a7bafb69d1b6b504fe159342c5e86e2c8d205c216756e14e0972b",
    assets: [
      {
        id: arclight,
        type: "cruiser",
        recipe: "6940862a293fcf5300ce0918ee0462fcf7a12dc95b1f28593bcf25be2833202b",
        geometry: arclightGeometry,
      },
      {
        id: providence,
        type: "cruiser",
        recipe: "2b8d33303b8a5e5bb467eb1a59e17cef7013ecf28d45b2431db70d0729317f56",
        geometry: providenceGeometry,
      },
      {
        id: venator,
        type: "cruiser",
        recipe: "dc69428823bfe590dc80f084144c61618971d26c16bdd594db3c6b5b1b98ac9e",
        geometry: venatorGeometry,
      },
      {
        id: falcon,
        type: "freighter",
        recipe: "aca442a7da03d96942f89dc33f8299f94159f703bb8877e8bfc2d72ea0b0e8c0",
        geometry: falconGeometry,
      },
      {
        id: station,
        type: "battle station",
        recipe: "42571e0897a80ad7e7d076c3fc5bdb8b092989cc62908852f9a8f17fc678fbd1",
        geometry: stationGeometry,
      },
      {
        id: laatProvider,
        type: "gunship",
        recipe: "436d26b318458b98e8fc0dd6cce56aec9e348873362d768ce22d43f47ae805da",
        geometry: laatGeometry,
      },
      {
        id: munificent,
        type: "frigate",
        recipe: "2475382ab956d5968e73e01547dab01f983fa0f25c9f9efed3a6854914569287",
        geometry: "1a2c41978eb12ce7f556b6a480b24d66231ae5b425296d7af5c41ec1358930a1",
      },
    ],
  },
] as const;

it.each(retained)(
  "reopens exact $manifest.version recipes and reproduces their LOD 2 buffers",
  async ({ manifest, digest, assets }) => {
    const { catalog, registry } = await install(manifest);
    expect(catalog.packPin("star-wars")?.digest).toBe(digest);
    for (const type of new Set(assets.map((asset) => asset.type)))
      expect(registry.discover(type, scope)).toMatchObject(
        assets
          .filter((asset) => asset.type === type)
          .map(({ id }) => ({ availability: "Linked", symbol: { id } })),
      );
    for (const [alias, id] of [
      ["venator", venator],
      ["providence", providence],
    ] as const)
      if (!assets.some((asset) => asset.id === id)) {
        expect(() => catalog.resolve(alias, "design", scope, "")).toThrow();
        expect(() => registry.open("cruiser", id, scope)).toThrow();
      }
    if (assets.some((asset) => asset.id === providence))
      expect(catalog.resolve(invisibleHand, "subject", scope, "").subject?.design).toBe(
        providenceDesign,
      );
    else expect(() => catalog.resolve(invisibleHand, "subject", scope, "")).toThrow();
    // A repeatable class can exist without a named individual. Older releases
    // must reject even a fully qualified pin from a later installation.
    for (const [provider, design, type, subject] of [
      [falcon, falconDesign, "freighter", millenniumFalcon],
      [station, deathStarDesign, "battle station", deathStar],
      [laatProvider, laatDesign, "gunship", undefined],
      [munificent, munificentDesign, "frigate", undefined],
    ] as const) {
      if (assets.some((asset) => asset.id === provider)) {
        if (subject)
          expect(catalog.resolve(subject, "subject", scope, "").subject?.design).toBe(design);
        expect(catalog.resolve(design, "design", scope, "").design?.type).toBe(
          catalog.resolve(type, "type", scope, "").id,
        );
      } else {
        if (subject) expect(() => catalog.resolve(subject, "subject", scope, "")).toThrow();
        expect(() => catalog.resolve(design, "design", scope, "")).toThrow();
        expect(() => registry.discover(type, scope)).toThrow();
        expect(() => registry.open(type, provider, scope)).toThrow();
      }
      expect(() => catalog.resolve(design, "subject", scope, "")).toThrow();
    }
    expect(() => catalog.resolve(imperialDesign, "design", scope, "")).toThrow();
    expect(() => registry.open("cruiser", imperialProvider, scope)).toThrow();
    const restored = (await install(manifest)).registry;
    const current = (await install(starWarsManifest)).registry;
    for (const asset of assets) {
      const { input, control } = await shipRequest(
        catalog.lock,
        asset.id === station ? 150000 : 1600,
      );
      const { token, budget } = input;
      const prepared = await registry.open(asset.type, asset.id, scope).prepare(input, control);
      if (prepared.kind !== "Witness") throw Error("Legacy preparation failed");
      expect(prepared.value.digest).toBe(asset.recipe);

      // Each saved recipe names its original pack even when a later edition shares its geometry.
      const request = { prepared: structuredClone(prepared.value), level: 2, token, budget };
      await expect(
        current.open(asset.type, asset.id, scope).build(request, control),
      ).rejects.toMatchObject({
        code: "PackageUnavailable",
      });
      const built = await restored.open(asset.type, asset.id, scope).build(request, control);
      if (built.kind !== "Witness") throw Error("Legacy rematerialization failed");
      const hash = createHash("sha256");
      for (const batch of built.value.geometry) {
        hash.update(canonicalJson(batch.surfaces));
        for (const stream of [batch.positions, batch.normals, batch.indices])
          hash.update(new Uint8Array(stream.buffer, stream.byteOffset, stream.byteLength));
      }
      expect(hash.digest("hex")).toBe(asset.geometry);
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

it("restores the pinned Imperial ship from the last catalog without level props", async () => {
  // Measured in the released 1.7 catalog before introducing the new provider IDs.
  const { catalog, registry } = await install(starWarsManifest1_7);
  expect(catalog.packPin("star-wars")?.digest).toBe(
    "4e5f50ad96f5b780d44348962e0a4ffef3eb67344ede919d97515dc1c3798780",
  );
  const { input, control } = await shipRequest(catalog.lock);
  const operation = registry.open("cruiser", imperialProvider, scope);
  const prepared = await operation.prepare(input, control);
  if (prepared.kind !== "Witness") throw Error("Legacy preparation failed");
  expect(prepared.value.digest).toBe(
    "ff04dd04c0a40a12795ed4a2085d62f260dd0fb0920c12524aafd03fa324b0a6",
  );
  const request = { prepared: prepared.value, level: 2, token: input.token, budget: input.budget };
  const current = (await install(starWarsManifest)).registry;
  await expect(
    current.open("cruiser", imperialProvider, scope).build(request, control),
  ).rejects.toMatchObject({
    code: "PackageUnavailable",
  });
  const built = await operation.build(request, control);
  if (built.kind !== "Witness") throw Error("Legacy rematerialization failed");
  const hash = createHash("sha256");
  for (const batch of built.value.geometry) {
    hash.update(canonicalJson(batch.surfaces));
    for (const stream of [batch.positions, batch.normals, batch.indices])
      hash.update(new Uint8Array(stream.buffer, stream.byteOffset, stream.byteLength));
  }
  expect(hash.digest("hex")).toBe(
    "fa996bc03a68a336d07f33145269f0d32fa7cc47b610dab9c774c923d517d79b",
  );
});

it("keeps the shipped Theed edition and does not link any Invisible Hand prop through it", async () => {
  const { catalog, registry } = await install(starWarsManifest1_10);
  expect(catalog.packPin("star-wars")?.digest).toBe(
    "8584860960c70a41fee1eaadd70228ac8a5b2df512b4c5112c007c64bdc4a8c4",
  );
  expect(
    typeof registry.open("star-wars:palace.Throne", "star-wars:palace.makeThrone", scope).build,
  ).toBe("function");
  expect(() => catalog.resolve("star-wars:hand.deckMount", "value", scope, "")).toThrow();

  const current = await install(starWarsManifest);
  // Every advertised Hand furnishing must link to a real operation; the room
  // and architecture contribute vocabulary only, never fake World providers.
  const props = starWarsManifest1_11.symbols.filter(
    (symbol) => symbol.kind === "provider" && symbol.id.startsWith("star-wars:hand."),
  );
  expect(props).toHaveLength(4);
  for (const prop of props) {
    if (prop.kind !== "provider") throw Error("Expected a furnishing provider.");
    const output = prop.outputs?.[0];
    if (output === undefined) throw Error("Furnishing provider must declare an output.");
    expect(typeof current.registry.open(output, prop.id, scope).build).toBe("function");
    expect(() => registry.open(output, prop.id, scope)).toThrow();
  }
  expect(current.catalog.resolve("star-wars:hand.deckMount", "value", scope, "").id).toBe(
    "star-wars:hand.deckMount",
  );
  expect(
    typeof current.registry.open("star-wars:palace.Throne", "star-wars:palace.makeThrone", scope)
      .build,
  ).toBe("function");
});

it("keeps the exact independent observation furnishing edition loadable", async () => {
  const { catalog, registry } = await install(starWarsManifest1_11);
  expect(catalog.packPin("star-wars")?.digest).toBe(
    "bdbbf16ca0c17fd8e9a31d1460702f55f29e9411e11930a7baf0d44c388f7ad3",
  );
  expect(
    typeof registry.open(
      "star-wars:hand.ObservationSeat",
      "star-wars:hand.makeObservationSeat",
      scope,
    ).build,
  ).toBe("function");
  expect(() => catalog.resolve("star-wars:handRoute.fixed", "value", scope, "")).toThrow();
  const current = await install(starWarsManifest);
  const operation = walkInConsoleSymbols.find((symbol) => symbol.kind === "provider");
  const output = operation?.outputs?.[0];
  if (!operation || !output)
    throw Error("Walk-in console does not advertise a standalone provider.");
  expect(typeof current.registry.open(output, operation.id, scope).build).toBe("function");
  expect(() => registry.open(output, operation.id, scope)).toThrow();
  expect(current.catalog.resolve("star-wars:handRoute.fixed", "value", scope, "").id).toBe(
    "star-wars:handRoute.fixed",
  );
});

it("retains the exact observation-route edition and installs the new hangar families independently", async () => {
  const old = await install(starWarsManifest1_12);
  expect(old.catalog.packPin("star-wars")?.digest).toBe(
    "ff4bf24dd5fcee550a97f93cb81591970f5c70f57f422bd58af5ff236c983dba",
  );
  const current = await install(starWarsManifest1_13);
  const inherited = new Set(starWarsManifest1_12.symbols.map((s) => s.id));
  const added = starWarsManifest1_13.symbols.filter(
    (s) => s.kind === "provider" && !inherited.has(s.id),
  );
  expect(added).toHaveLength(9);
  for (const s of added) {
    const out = "outputs" in s ? s.outputs[0] : undefined;
    if (!out) throw Error("No advertised output for " + s.id);
    expect(typeof current.registry.open(out, s.id, scope).build).toBe("function");
    expect(() => old.registry.open(out, s.id, scope)).toThrow();
  }
});

it("retains the exact hangar edition and links only the five bridge furnishing operations", async () => {
  const old = await install(starWarsManifest1_13);
  expect(old.catalog.packPin("star-wars")?.digest).toBe(
    "e35b170f33d74d6e7181c6cfe2168c627b3e79da525a8a1b835d225f2989bd65",
  );
  const current = await install(starWarsManifest1_14);
  const inherited = new Set(starWarsManifest1_13.symbols.map((s) => s.id));
  const added = starWarsManifest1_14.symbols.filter(
    (s) => s.kind === "provider" && !inherited.has(s.id),
  );
  expect(added).toHaveLength(5);
  for (const s of added) {
    const out = "outputs" in s ? s.outputs[0] : undefined;
    if (!out) throw Error("No advertised output for " + s.id);
    expect(typeof current.registry.open(out, s.id, scope).build).toBe("function");
    expect(() => old.registry.open(out, s.id, scope)).toThrow();
  }
});

it("retains the exact bridge edition and adds the two escape pod operations", async () => {
  const old = await install(starWarsManifest1_14);
  expect(old.catalog.packPin("star-wars")?.digest).toBe(
    "2f5ddf0b144891c56bdc395f19c31ced2a7df55fbb963ab6dfb3d63e0460ff21",
  );
  const current = await install(starWarsManifest1_15);
  const inherited = new Set(starWarsManifest1_14.symbols.map((s) => s.id));
  const added = starWarsManifest1_15.symbols.filter(
    (s) => s.kind === "provider" && !inherited.has(s.id),
  );
  expect(added).toHaveLength(2);
  for (const s of added) {
    const out = "outputs" in s ? s.outputs[0] : undefined;
    if (!out) throw Error("No advertised output for " + s.id);
    expect(typeof current.registry.open(out, s.id, scope).build).toBe("function");
    expect(() => old.registry.open(out, s.id, scope)).toThrow();
  }
});

it("retains the exact Invisible Hand layout edition alongside the Jedi Temple", async () => {
  const old = await install(starWarsManifest1_16);
  expect(old.catalog.packPin("star-wars")?.digest).toBe(
    "45cc6a3078646401471a2cb85e638a1a999ac8fab9aa50116bcb16e47ec9b073",
  );
  const current = await install(starWarsManifest);
  expect(current.catalog.packPin("star-wars")?.version).toBe("1.17.0");
  expect(starWarsManifest.symbols.slice(0, starWarsManifest1_16.symbols.length)).toEqual(
    starWarsManifest1_16.symbols,
  );
  expect(starWarsManifest.symbols.length).toBeGreaterThan(starWarsManifest1_16.symbols.length);
});

it("retains the exact escape pod edition and links the broadside prop operations", async () => {
  const old = await install(starWarsManifest1_15);
  expect(old.catalog.packPin("star-wars")?.digest).toBe(
    "bd0049e988066a10625c7d645b5eb818df67e1f4811c8d9a7c0bb896e4cf5fb3",
  );
  const current = await install(starWarsManifest);
  const inherited = new Set(starWarsManifest1_15.symbols.map((s) => s.id));
  const added = starWarsManifest.symbols.filter(
    (s) => s.kind === "provider" && !inherited.has(s.id),
  );
  expect(added).toHaveLength(3);
  for (const s of added) {
    const out = "outputs" in s ? s.outputs[0] : undefined;
    if (!out) throw Error("No advertised output for " + s.id);
    expect(typeof current.registry.open(out, s.id, scope).build).toBe("function");
    expect(() => old.registry.open(out, s.id, scope)).toThrow();
  }
});
