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
  /** @param pack - Exact selected manifest digest. @param wait - Optional scheduler hook for a cancelled preparation.
   * @param multiple - Seal an explicit output in the multi-output edition. Its beacon volume is twice as wide. */
  public constructor(
    private readonly pack: string,
    private readonly wait?: () => Promise<void>,
    private readonly multiple = false,
  ) {}

  /** @param input - Validated output, independent of the caller's spelling. @returns Which output needs preparation. */
  public plan(input: ProviderInput<number>): ProviderResult<ProviderData> {
    return { kind: "Witness", value: input.outputType ?? null };
  }

  /** @param input - Authorized preparation. @returns Digest-pinned empty trigger recipe. */
  public async prepare(input: ProviderInput<number>): Promise<ProviderResult<FixtureRecipe>> {
    await this.wait?.();
    const width = input.outputType === symbol("Beacon") ? input.params * 2 : input.params;
    return {
      kind: "Witness",
      value: await sealAssetRecipe({
        provider: symbol("triggerProvider"),
        ...(this.multiple && input.outputType && { outputType: input.outputType }),
        packageDigest: this.pack,
        catalog: input.catalog,
        dependencyFingerprint: input.dependencyFingerprint,
        recipeVersion: 1,
        width,
        construction: {
          schemaVersion: 1,
          bounds: { min: [0, 0, 0], max: [width, 1, 1] },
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

/** @param wait - Optional deterministic async barrier for compiler cancellation.
 * @param multiple - Install a second eligible output under this provider. @returns Locked runtime fixture. */
async function fixture(wait?: () => Promise<void>, multiple = false) {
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
          { id: symbol("Beacon"), kind: "type", label: "Beacon", parents: [symbol("Marker")] },
          { id: symbol("Other"), kind: "type", label: "Other" },
          {
            id: symbol("triggerProvider"),
            kind: "provider",
            label: "Fixture Trigger",
            outputs: multiple ? [symbol("Trigger"), symbol("Beacon")] : [symbol("Trigger")],
            settings: [symbol("one")],
          },
        ],
      },
    ],
  );
  const create = vi.fn(() => new FixtureProvider(pin.digest, wait, multiple));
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

it("retains the exact declared package pin while the catalog hash is asynchronous", async () => {
  const supplied = { namespace: "fixture", version: "1.0.0", digest: "a".repeat(64) };
  const pending = Catalog.open(
    [supplied],
    [{ ...supplied, symbols: [{ id: symbol("one"), kind: "setting", label: "Setting" }] }],
  );
  // The caller is free to replace its mutable install-list entry after the
  // request. The accepted catalog must retain the pin its hash actually used.
  supplied.digest = "b".repeat(64);
  const catalog = await pending;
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
  expect(planned.value).not.toHaveProperty("outputType"); // Cold compatibility with the original single-output format.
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

it("pins the exact selected output of one multi-output provider through plan, prepare, and an independent cold registry", async () => {
  const { registry, authority, input, catalog, linked, create } = await fixture(undefined, true);
  const control = { signal: new AbortController().signal };
  const id = symbol("triggerProvider");
  expect(() => registry.open("marker", id, authority)).toThrow("Select a concrete provider output");
  expect(() => registry.open(symbol("Other"), id, authority)).toThrow(NoProvider);
  expect(create).not.toHaveBeenCalled();
  const trigger = registry.open(symbol("Trigger"), id, authority);
  const beacon = registry.open(symbol("Beacon"), id, authority);
  expect(await trigger.plan?.(input, control)).toEqual({
    kind: "Witness",
    value: symbol("Trigger"),
  });
  expect(await beacon.plan?.(input, control)).toEqual({ kind: "Witness", value: symbol("Beacon") });
  await expect(
    trigger.prepare({ ...input, outputType: symbol("Beacon") }, control),
  ).rejects.toMatchObject({ code: "InvalidRequirement", path: "/outputType" });
  const narrow = await trigger.prepare(input, control);
  const wide = await beacon.prepare(input, control);
  if (narrow.kind !== "Witness" || wide.kind !== "Witness")
    throw Error("Missing output-specific constructions");
  expect(narrow.value).toMatchObject({
    outputType: symbol("Trigger"),
    width: 1,
    construction: { bounds: { max: [1, 1, 1] } },
  });
  expect(wide.value).toMatchObject({
    outputType: symbol("Beacon"),
    width: 2,
    construction: { bounds: { max: [2, 1, 1] } },
  });
  expect(narrow.value.digest).not.toBe(wide.value.digest);
  // Both genuine, correctly hashed recipes have the same provider and package. Those
  // pins alone cannot justify building one output as the other after deserialization.
  const cold = new AssetRegistry(catalog, [linked]);
  const restored = cold.open(symbol("Trigger"), id, authority);
  const demand = {
    level: 0,
    token: input.token,
    budget: input.budget,
    prepared: structuredClone(narrow.value),
  };
  expect(await restored.build(demand, control)).toMatchObject({
    kind: "Witness",
    value: { recipe: narrow.value.digest },
  });
  await expect(
    restored.build({ ...demand, prepared: structuredClone(wide.value) }, control),
  ).rejects.toMatchObject({ code: "InvalidAsset", path: "/recipe/outputType" });
  const { digest, outputType, ...rest } = narrow.value;
  const untyped = await sealAssetRecipe(rest);
  expect(outputType).toBe(symbol("Trigger"));
  expect(untyped.digest).not.toBe(digest);
  await expect(restored.build({ ...demand, prepared: untyped }, control)).rejects.toMatchObject({
    code: "InvalidAsset",
    path: "/recipe/outputType",
  });
});
