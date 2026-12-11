import { expect, it, vi } from "vitest";
import {
  Catalog,
  parseDurableId,
  parseLocalId,
  parseSymbol,
  parseWorldSeed,
} from "@scenurgy/contracts";
import { linkAssetProvider, sealAssetRecipe } from "@scenurgy/asset-sdk";
import type {
  BuiltAsset,
  BuildRequest,
  PreparedAsset,
  Provider,
  ProviderControl,
  ProviderData,
  ProviderInput,
  ProviderResult,
} from "@scenurgy/asset-sdk";
import { AssetRegistry, NoProvider } from "@scenurgy/asset-runtime";

/** @param name - Local fixture vocabulary. @returns Qualified symbol owned by the fixture manifest. */
const symbol = (name: string) => parseSymbol("fixture:" + name, "");
/** @param value - Fixture identity. @returns Valid durable key. */
const id = (value: string) => parseDurableId(value, "");

/** Intentionally geometry-free recipe for exercising registry scope, hashing and invocation. */
interface FixtureRecipe extends PreparedAsset {
  /** Provider-private parameter that must be covered by the complete recipe hash. */ readonly width: number;
}

/** Trusted provider implementing the SDK without importing the runtime registry. */
class FixtureProvider implements Provider<number, FixtureRecipe, BuiltAsset> {
  /** @param pack - Exact selected manifest digest. @param wait - Optional scheduler hook for a cancelled preparation. */
  public constructor(
    private readonly pack: string,
    private readonly wait?: () => Promise<void>,
  ) {}

  /** @param input - Authorized preparation. @returns Digest-pinned empty trigger recipe. */
  public async prepare(input: ProviderInput<number>): Promise<ProviderResult<FixtureRecipe>> {
    await this.wait?.();
    return {
      kind: "Witness",
      value: await sealAssetRecipe({
        provider: symbol("triggerProvider"),
        packageDigest: this.pack,
        catalog: input.catalog,
        dependencyFingerprint: input.dependencyFingerprint,
        recipeVersion: 1,
        width: input.params,
        construction: {
          schemaVersion: 1,
          bounds: { min: [0, 0, 0], max: [input.params, 1, 1] },
          accuracy: "conservative",
          parts: [],
          slots: [],
          attachments: [],
          supports: [],
          colliders: [],
          body: { kind: "static" },
          fracture: { kind: "none", reason: symbol("inspectionOnly") },
          lods: [
            { level: 0, deviation: 0, maxTriangles: 0, maxBytes: 0, exactParts: [], ports: [] },
          ],
        },
      }),
    };
  }

  /** @param input - Independently decoded durable fixture recipe. @returns Empty CPU materialization. */
  public build(input: BuildRequest<FixtureRecipe>): ProviderResult<BuiltAsset> {
    return {
      kind: "Witness",
      value: { schemaVersion: 1, recipe: input.prepared.digest, level: input.level, geometry: [] },
    };
  }
}

/** @param wait - Optional deterministic async barrier for compiler cancellation. @returns Locked runtime fixture. */
async function fixture(wait?: () => Promise<void>) {
  const pin = { namespace: "fixture", version: "1.0.0", digest: "a".repeat(64) };
  const catalog = await Catalog.open(
    [pin],
    [
      {
        ...pin,
        symbols: [
          { id: symbol("one"), kind: "setting", label: "Enabled setting" },
          { id: symbol("two"), kind: "setting", label: "Restricted setting" },
          { id: symbol("Marker"), kind: "type", label: "Marker", aliases: ["marker"] },
          { id: symbol("Trigger"), kind: "type", label: "Trigger", parents: [symbol("Marker")] },
          { id: symbol("Other"), kind: "type", label: "Other" },
          {
            id: symbol("triggerProvider"),
            kind: "provider",
            label: "Fixture Trigger",
            outputs: [symbol("Trigger")],
            settings: [symbol("one")],
          },
        ],
      },
    ],
  );
  const create = vi.fn(() => new FixtureProvider(pin.digest, wait));
  const linked = linkAssetProvider({
    pin,
    id: symbol("triggerProvider"),
    create,
    params: (value) => {
      if (typeof value !== "number" || !Number.isFinite(value) || value <= 0)
        throw new RangeError("Invalid fixture parameter");
      return value;
    },
    prepared: (value) => {
      if (!("width" in value) || typeof value.width !== "number" || !Number.isFinite(value.width))
        throw new RangeError("Missing prepared width");
      return { ...value, width: value.width };
    },
  });
  const authority = { setting: symbol("one"), continuity: id("story:one") };
  const token = {
    world: id("world:one"),
    timeline: id("timeline:one"),
    writerEpoch: 1,
    revision: 0,
    session: id("session:one"),
    branch: parseLocalId("root", ""),
    job: parseLocalId("prepare", ""),
  };
  const input: ProviderInput<ProviderData> = {
    params: 1,
    frame: id("frame:zero"),
    scope: { min: [-1, -1, -1], max: [1, 1, 1] },
    token,
    catalog: catalog.lock,
    seed: parseWorldSeed(7),
    feature: "marker/one",
    reads: [],
    dependencyFingerprint: "b".repeat(64),
    budget: { bytes: 4096, triangles: 64, work: 256 },
  };
  return {
    pin,
    catalog,
    linked,
    create,
    authority,
    input,
    registry: new AssetRegistry(catalog, [linked]),
  };
}

it("discovers compatible pinned metadata without running code and distinguishes unavailable packages", async () => {
  const { catalog, linked, create, authority, registry } = await fixture();
  expect(registry.discover("marker", authority)).toMatchObject([
    { symbol: { id: symbol("triggerProvider") }, availability: "Linked" },
  ]);
  expect(registry.discover("marker", { ...authority, setting: symbol("two") })).toEqual([]);
  expect(registry.discover(symbol("Other"), authority)).toEqual([]);
  expect(() => registry.open(symbol("Other"), symbol("triggerProvider"), authority)).toThrow(
    NoProvider,
  );
  const cold = new AssetRegistry(catalog, []);
  expect(cold.discover("marker", authority)).toMatchObject([{ availability: "Unlinked" }]);
  expect(() => cold.open("marker", symbol("triggerProvider"), authority)).toThrow(
    "unavailable at its pinned manifest",
  );
  expect(
    () => new AssetRegistry(catalog, [{ ...linked, pin: { ...linked.pin, version: "1.0.1" } }]),
  ).toThrow("Exact provider manifest pin unavailable");
  expect(() => new AssetRegistry(catalog, [linked, linked])).toThrow("Duplicate provider");
  expect(create).not.toHaveBeenCalled();
  registry.open("marker", symbol("triggerProvider"), authority);
  expect(create).toHaveBeenCalledOnce();
});

it("retains the exact declared package pin while the catalog hash is asynchronous",async()=>{
  const supplied={namespace:"fixture",version:"1.0.0",digest:"a".repeat(64)};
  const pending=Catalog.open([supplied],[{...supplied,symbols:[{id:symbol("one"),kind:"setting",label:"Setting"}]}]);
  // The caller is free to replace its mutable install-list entry after the
  // request. The accepted catalog must retain the pin its hash actually used.
  supplied.digest="b".repeat(64);
  const catalog=await pending;
  expect(catalog.packPin("fixture")?.digest).toBe("a".repeat(64));
});

it("binds verified construction to complete recipe bytes and restores the same pinned operation", async () => {
  const { registry, authority, input, catalog, linked } = await fixture();
  const operation = registry.open("marker", symbol("triggerProvider"), authority);
  const finish =
    vi.fn<NonNullable<ReturnType<NonNullable<ProviderControl["observe"]>>["finish"]>>();
  const child = () => ({ child, finish });
  const control = { signal: new AbortController().signal, observe: () => child() };
  const planned = await operation.prepare(input, control);
  if (planned.kind !== "Witness") throw new Error("Expected verified recipe");
  expect(planned.value).toMatchObject({
    catalog: input.catalog,
    dependencyFingerprint: input.dependencyFingerprint,
  });
  expect(Object.isFrozen(planned.value.construction)).toBe(true);
  const reopened = new AssetRegistry(catalog, [linked]).open(
    "marker",
    symbol("triggerProvider"),
    authority,
  );
  const demand = {
    prepared: structuredClone(planned.value),
    level: 0,
    token: { ...input.token, writerEpoch: 2 },
    budget: input.budget,
  };
  expect(await reopened.build(demand, control)).toMatchObject({
    kind: "Witness",
    value: { recipe: planned.value.digest, level: 0 },
  });
  // Changing an extra provider-native field must invalidate the hash even
  // when every common SDK field remains well-formed and the pin is unchanged.
  const changed = { ...demand, prepared: { ...demand.prepared, width: 2 } };
  await expect(reopened.build(changed, control)).rejects.toMatchObject({
    code: "InvalidAsset",
    path: "/recipe/digest",
  });
  expect(finish).toHaveBeenCalledWith("ok", "Witness");
  expect(finish).toHaveBeenCalledWith("error", "InvalidAsset");
});

it("retires a suspended provider invocation before exposing its late candidate", async () => {
  // Promise construction installs the release function synchronously, while
  // the preparation stays suspended until the test retires its owner.
  let release: () => void = () => {
    throw new Error("Provider barrier was not installed");
  };
  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });
  const { registry, authority, input } = await fixture(() => promise);
  const operation = registry.open("marker", symbol("triggerProvider"), authority);
  const finish =
    vi.fn<NonNullable<ReturnType<NonNullable<ProviderControl["observe"]>>["finish"]>>();
  const child = () => ({ child, finish });
  const controller = new AbortController();
  const pending = operation.prepare(input, { signal: controller.signal, observe: () => child() });
  controller.abort();
  release();
  await expect(pending).rejects.toMatchObject({ name: "AbortError" });
  expect(finish).toHaveBeenCalledWith("cancelled", "Cancelled");
});
