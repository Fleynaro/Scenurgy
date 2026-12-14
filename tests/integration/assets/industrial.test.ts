import { expect, it } from "vitest";
import { AssetRegistry, NoProvider } from "@scenurgy/asset-runtime";
import {
  canonicalAssetRecipe,
  decodeAssetRecipeRecord,
  validatePreparedAsset,
  type BuiltAsset,
} from "@scenurgy/asset-sdk";
import { canonicalHash, canonicalJson, loadCatalog } from "@scenurgy/contracts";
import {
  legacyBuildingsManifest1_0,
  legacyBuildingsManifest1_1,
  legacyBuildingsManifest1_2,
  linkIndustrial,
} from "@scenurgy/buildings-pack";
import { linkWorkerAssetRegistry } from "../../../apps/client/assets/committed/worker-asset-registry";
import { budget, fixture, output, provider, scope } from "./industrial-fixture";
import { draws, geometryDigest, triangleCount } from "./starship-probes";

/** @param built - Actual transferred representation.
 * @returns Owned backing bytes, counting aliased views exactly once. */
function bytes(built: BuiltAsset) {
  const stores = new Set<ArrayBufferLike>();
  for (const g of built.geometry) {
    stores.add(g.positions.buffer).add(g.normals.buffer).add(g.indices.buffer);
    if (g.mapping.kind === "uv0") stores.add(g.mapping.uv.buffer);
  }
  return [...stores].reduce((n, s) => n + s.byteLength, 0);
}

it("replays an occupied industrial hall with detached yard and stable contact at three levels", async () => {
  const { catalog, pin, input, registry, prepare, build, control } = await fixture();
  const worker = await linkWorkerAssetRegistry(catalog, control.signal);
  for (const host of [registry, worker]) {
    expect(host.discover(output, scope)).toMatchObject([
      { availability: "Linked", symbol: { id: provider, outputs: [output] } },
    ]);
    expect(() => host.open("buildings:House", provider, scope)).toThrow(NoProvider);
  }
  expect(() => linkIndustrial({ ...pin, version: "1.0.0" })).toThrow();
  expect(
    () => new AssetRegistry(catalog, [linkIndustrial({ ...pin, digest: "0".repeat(64) })]),
  ).toThrow();

  // This combination is independent of editor presets. Both seed variation
  // and restoration must operate on the same sealed physical inventory.
  const pins = {
    purpose: "fabrication",
    profile: "chamfer",
    width: 21,
    depth: 24,
    floors: 2,
    storeyHeight: 5.4,
    roof: "sawtooth",
    serviceRooms: "paired",
    stairSide: "right",
    mezzanine: true,
    silos: 2,
    tanks: 1,
    stacks: 1,
    pipes: 2,
    victorian: 0.46,
    highTech: 0.72,
    abandonment: 0.29,
    interior: true,
  };
  const prepared = await prepare(pins);
  expect(prepared).toMatchObject({ provider, packageDigest: pin.digest, parameters: pins });
  expect((await prepare(pins)).digest).toBe(prepared.digest);
  const restored = validatePreparedAsset(
    decodeAssetRecipeRecord(JSON.parse(canonicalAssetRecipe(prepared))),
  );
  const c = restored.construction;
  const names = new Map(c.parts.map((p) => [String(p.id), p.type]));
  for (const id of new Set(names.values()))
    expect(catalog.resolve(id, "type", scope, "").id).toBe(id);
  for (const [name, count] of Object.entries({
    IndustrialHall: 1,
    Room: 4,
    ElevatorShaft: 2,
    Mezzanine: 1,
    Silo: 2,
    StorageTank: 1,
    Chimney: 1,
  }))
    expect(c.parts.filter((p) => p.type === "buildings:" + name)).toHaveLength(count);
  expect(c.attachments).toHaveLength(1);
  expect(c.lods.map((l) => l.level)).toEqual([0, 1, 2]);
  expect(
    c.parts.length +
      c.colliders.length +
      c.slots.length +
      c.attachments.length +
      c.supports.length +
      c.lods.length,
  ).toBeLessThanOrEqual(8192);
  const contacts = structuredClone(c.colliders);
  const op = worker.open(output, provider, scope);
  let triangles = Infinity,
    storage = Infinity;
  for (const lod of c.lods) {
    const built = await build(prepared, lod.level);
    const cold = await op.build(
      { prepared: restored, level: lod.level, budget, token: input.token },
      control,
    );
    if (cold.kind !== "Witness")
      throw Error("Cold industrial restore failed " + JSON.stringify(cold));
    expect(geometryDigest(cold.value)).toBe(geometryDigest(built));
    const actual = draws(restored, cold.value);
    expect(new Set(actual.map((d) => d.part))).toEqual(new Set(lod.exactParts));
    expect(actual.some((d) => names.get(d.part) === "buildings:StairTread")).toBe(lod.level === 0);
    for (const port of [...c.supports, ...c.attachments]) expect(lod.ports).toContain(port.id);
    const count = triangleCount(built),
      size = bytes(built);
    expect(count).toBe(lod.maxTriangles);
    expect(size).toBeLessThanOrEqual(Math.min(lod.maxBytes, budget.bytes));
    expect(count).toBeLessThan(triangles);
    expect(size).toBeLessThan(storage);
    triangles = count;
    storage = size;
    if (!lod.level)
      expect(geometryDigest(await build(await prepare(pins, 9198), 0))).not.toBe(
        geometryDigest(built),
      );
  }
  expect(c.colliders).toEqual(contacts);
  const tampered = { ...restored, variation: -1 };
  await expect(build(tampered, 0)).rejects.toMatchObject({ code: "InvalidAsset" });
}, 30000);

it("distinguishes industrial recipe errors, scope rejection, cancellation and budget exhaustion", async () => {
  const { operation, input, control, prepare } = await fixture();
  for (const params of [
    { floors: 0 },
    { serviceRooms: "off" },
    { lod: "near" },
    { cutaway: 1 },
    { gates: 1.5 },
    { interior: 1 },
  ])
    await expect(operation.prepare({ ...input, params }, control)).rejects.toMatchObject({
      code: "InvalidAsset",
    });
  await expect(
    operation.prepare({ ...input, scope: { min: [-2, -1, -2], max: [2, 8, 2] } }, control),
  ).resolves.toMatchObject({ kind: "RejectedAssignment" });
  const exhausted = { kind: "Unknown", reason: "BudgetExceeded" };
  // LOD2 may fit its own rendering budget even when the complete static
  // descriptor cannot fit in one recipe. A smaller LOD cannot erase parts.
  await expect(
    operation.prepare(
      { ...input, params: { floors: 10, bodies: 3, storeyHeight: 12, interior: true } },
      control,
    ),
  ).resolves.toMatchObject(exhausted);
  const prepared = await prepare({ interior: false, floors: 2, stacks: 0, roof: "flat" });
  expect(prepared.construction.attachments).toHaveLength(0);
  const request = { prepared, level: 0, budget, token: input.token };
  for (const key of ["work", "bytes", "triangles"]) {
    const allowance = { ...budget, [key]: 0 };
    await expect(
      operation.prepare({ ...input, budget: allowance }, control),
    ).resolves.toMatchObject(exhausted);
    await expect(
      operation.build({ ...request, budget: allowance }, control),
    ).resolves.toMatchObject(exhausted);
  }
  await expect(operation.build({ ...request, level: 3 }, control)).resolves.toMatchObject({
    kind: "Unknown",
    reason: "Unsupported",
  });
  const cancelled = { signal: AbortSignal.abort() };
  await expect(operation.prepare(input, cancelled)).rejects.toMatchObject({ name: "AbortError" });
  await expect(operation.build(request, cancelled)).rejects.toMatchObject({ name: "AbortError" });
}, 30000);

it("retains the three pre-industrial Buildings catalogs without importing newer operations", async () => {
  const { input, control } = await fixture();
  // Exact digests distinguish a retained manifest from one rebuilt by
  // accidentally appending a newer family's symbols under a historical version.
  const editions = [
    [
      legacyBuildingsManifest1_0,
      "f259e458e82f5b463daef862103eee9b94d373d10d6ace6773014bd1b3c49fae",
      "buildings:House",
      "buildings:houses",
    ],
    [
      legacyBuildingsManifest1_1,
      "4ff81b2d7ba35408672e43bc5f205c693369302228843d09fb1f92c5886c9778",
      "buildings:ApartmentBuilding",
      "buildings:apartments",
    ],
    [
      legacyBuildingsManifest1_2,
      "0e27c518d605c822600f76ba4c4dccdbf37308a9280b79cd619580f2c44bb0a1",
      "buildings:CommercialBuilding",
      "buildings:commercial",
    ],
  ] as const;
  for (const [manifest, digest, product, operation] of editions) {
    expect(await canonicalHash(manifest)).toBe(digest);
    const pin = { namespace: manifest.namespace, version: manifest.version, digest };
    expect(() => linkIndustrial(pin)).toThrow();
    const district = {
      schemaVersion: 1,
      namespace: "district",
      version: "1.0.0",
      dependencies: [pin],
      symbols: [{ id: scope.setting, kind: "setting", label: "Retained industrial district" }],
    };
    const site = {
      namespace: district.namespace,
      version: district.version,
      digest: await canonicalHash(district),
    };
    const encoder = new TextEncoder();
    const bytes = new Map([
      [pin.digest, encoder.encode(canonicalJson(manifest))],
      [site.digest, encoder.encode(canonicalJson(district))],
    ]);
    const catalog = await loadCatalog([pin, site], {
      read: (requested) => Promise.resolve(bytes.get(requested.digest)),
    });
    const worker = await linkWorkerAssetRegistry(catalog, control.signal);
    let unavailable: unknown;
    try {
      worker.open(output, provider, scope);
    } catch (error) {
      unavailable = error;
    }
    expect(unavailable).toMatchObject({ code: "UnknownVocabulary" });
    expect(worker.discover(product, scope)).toMatchObject([
      { availability: "Linked", symbol: { id: operation } },
    ]);
    const old = worker.open(product, operation, scope);
    const result = await old.prepare(
      { ...input, catalog: catalog.lock, params: { floors: 2, interior: false } },
      control,
    );
    if (result.kind !== "Witness") throw Error("Missing retained building " + manifest.version);
    expect(result.value.packageDigest).toBe(digest);
    const record = canonicalAssetRecipe(result.value);
    const prepared = validatePreparedAsset(decodeAssetRecipeRecord(JSON.parse(record)));
    const restored = await old.build({ prepared, level: 2, budget, token: input.token }, control);
    if (restored.kind !== "Witness") throw Error("Cannot restore " + manifest.version);
    expect(triangleCount(restored.value)).toBeGreaterThan(0);
  }
}, 30000);
