import { makeBeveledBox } from "@scenurgy/base-pack";
import { AssetRegistry } from "@scenurgy/asset-runtime";
import {
  hashAssetRecipe,
  linkAssetProvider,
  sealAssetRecipe,
  validatePreparedAsset,
} from "@scenurgy/asset-sdk";
import type {
  AssetConstruction,
  BuiltAsset,
  LocalPose,
  PreparedAsset,
  Provider,
  ProviderData,
  ProviderInput,
  ProviderResult,
} from "@scenurgy/asset-sdk";
import {
  canonicalHash,
  canonicalJson,
  loadCatalog,
  parseDurableId,
  parseLocalId,
  parseSymbol,
  parseWorldSeed,
} from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";

/** One test namespace, deliberately never installed in the browser. */
export const frameType = "test-stock:Frame";
const provider = parseSymbol("test-stock:construct", "");
const kind = parseSymbol("test-stock:member", "");
const stock = parseSymbol("test-stock:wood", "");
const mount = parseSymbol("test-stock:floor", "");
export const section = parseSymbol("test-stock:section", "");
const key = (s: string) => parseLocalId(s, "");
const id = (s: string) => parseDurableId("fixture:" + s, "");
const pose = (position: Vec3): LocalPose => ({ position, rotation: [0, 0, 0, 1] });
const central = key("beam");

/** @param height - Centre of the removable cross-member above the fixed rail.
 * @returns Analytic solid pieces, actual support locations and buried end faces.
 * Beam ends 10 mm inside the posts; the larger clear aperture reaches the west post. */
function assembly(height: number) {
  const pieces = [
    { id: key("post-west"), at: [-0.55, 0.5, 0], size: [0.24, 1, 0.24], fixed: true },
    { id: key("post-east"), at: [0.55, 0.5, 0], size: [0.24, 1, 0.24], fixed: true },
    { id: key("rail"), at: [0, 0.22, 0], size: [1.12, 0.12, 0.14], fixed: false },
    { id: central, at: [0, height, 0], size: [1.12, 0.1, 0.1], fixed: false },
  ] satisfies { id: ReturnType<typeof key>; at: Vec3; size: Vec3; fixed: boolean }[];
  const supports = pieces
    .filter((piece) => piece.fixed)
    .map(({ id: part, at }) => ({
      id: key(part + ".base"),
      part,
      pose: pose([0, -at[1], 0]),
      contract: mount,
      version: 1,
      mode: "requiresSupport" as const,
      tolerance: 0.002,
      required: true,
      loadNewtons: 10,
    }));
  const bonds = pieces.slice(0, 2).flatMap(({ id: post }) =>
    [key("rail"), central].map((part) => ({
      id: key(post + "." + part),
      pieces: [post, part] as const,
      resistance: 1,
      cap: key(part + "." + post + ".cap"),
    })),
  );
  const construction = {
    schemaVersion: 1,
    bounds: { min: [-0.67, 0, -0.12], max: [0.67, 1, 0.12] },
    accuracy: "conservative",
    parts: pieces.map(({ id, at }) => ({ id, type: kind, pose: pose(at) })),
    slots: [
      ...pieces.map(({ id: part }) => ({ id: key(part + ".solid"), part, appearance: stock })),
      ...bonds.map(({ cap: id, pieces: [, part] }) => ({ id, part, appearance: section })),
    ].map((slot) => ({ ...slot, substance: stock, optical: { kind: "opaque" as const } })),
    attachments: [],
    supports,
    body: { kind: "static" },
    colliders: pieces.map(({ id, size }) => ({
      id,
      part: id,
      pose: pose([0, 0, 0]),
      response: "solid" as const,
      shape: { kind: "box" as const, size },
    })),
    lods: [0, 1].map((level) => ({
      level,
      deviation: level * 0.001,
      maxTriangles: 48,
      maxBytes: 4096,
      exactParts: pieces.map(({ id }) => id),
      ports: supports.map(({ id }) => id),
    })),
    fracture: {
      kind: "local",
      recipe: "b".repeat(64),
      pieces: pieces.map(({ id, fixed, size }) => ({
        id,
        parts: [id],
        mass: 600 * size[0] * size[1] * size[2],
        supports: fixed ? [key(id + ".base")] : [],
      })),
      bonds,
    },
  } satisfies AssetConstruction;
  return { pieces, construction };
}

type StockRecipe = PreparedAsset & { readonly height: number };

/** @param height - Two distinct aperture elevations, chosen by test assignment.
 * @returns An independently opened exact SDK operation, geometry envelope and repeatable input. */
export async function connectedStock(height: number) {
  const manifest = {
    schemaVersion: 1,
    namespace: "test-stock",
    version: "1.0.0",
    dependencies: [],
    symbols: [
      { id: "test-stock:workshop", kind: "setting", label: "Stock fixture workshop" },
      { id: frameType, kind: "type", label: "Solid regression frame" },
      { id: kind, kind: "type", label: "Timber member" },
      { id: provider, kind: "provider", label: "Build regression frame", outputs: [frameType] },
      ...[stock, mount, section].map((s) => ({ id: s, kind: "value", label: s })),
    ],
  };
  const pin = {
    namespace: manifest.namespace,
    version: manifest.version,
    digest: await canonicalHash(manifest),
  };
  const catalog = await loadCatalog([pin], {
    read: () => Promise.resolve(new TextEncoder().encode(canonicalJson(manifest))),
  });
  const create = (): Provider<number, StockRecipe, BuiltAsset> => ({
    async prepare(input, control) {
      control.signal.throwIfAborted();
      const value = await sealAssetRecipe({
        provider,
        packageDigest: pin.digest,
        catalog: catalog.lock,
        recipeVersion: 1,
        dependencyFingerprint: input.dependencyFingerprint,
        height: input.params,
        construction: assembly(input.params).construction,
      });
      return { kind: "Witness", value };
    },
    async build({ prepared, level, budget }, control): Promise<ProviderResult<BuiltAsset>> {
      control.signal.throwIfAborted();
      const { digest, ...record } = prepared;
      const { construction, pieces } = assembly(record.height);
      if (
        record.packageDigest !== pin.digest ||
        (await hashAssetRecipe(record)) !== digest ||
        canonicalJson(construction) !== canonicalJson(record.construction) ||
        ![0, 1].includes(level)
      )
        return { kind: "Unknown", reason: "Unsupported" };
      if (budget.triangles < 48 || budget.bytes < 4096)
        return { kind: "Unknown", reason: "BudgetExceeded" };
      const geometry = pieces.map(({ id, size, at }) =>
        makeBeveledBox({
          id: key(id + ".mesh"),
          slot: key(id + ".solid"),
          size,
          materialScale: 0.1,
          radius: 0,
          steps: 1,
          pose: pose(at),
        }),
      );
      return { kind: "Witness", value: { schemaVersion: 1, level, recipe: digest, geometry } };
    },
  });
  const link = linkAssetProvider({
    pin,
    id: provider,
    create,
    params(value) {
      if (typeof value !== "number" || value < 0.57 || value > 0.9)
        throw new RangeError("Expected a beam inside the supported span");
      return value;
    },
    prepared(record) {
      if (!("height" in record) || typeof record.height !== "number")
        throw new RangeError("Missing certified beam elevation");
      return { ...validatePreparedAsset(record), height: record.height };
    },
  });
  /** Reopen a fresh registry operation, independent of any built geometry. */
  const open = () =>
    new AssetRegistry(catalog, [link]).open(frameType, provider, {
      setting: "test-stock:workshop",
    });
  const token = {
    world: id("world"),
    timeline: id("main"),
    session: id("assembly"),
    revision: 0,
    writerEpoch: 1,
    branch: key("root"),
    job: key("frame"),
  };
  const input: ProviderInput<ProviderData> = {
    params: height,
    frame: id("room"),
    token,
    seed: parseWorldSeed(1729),
    catalog: catalog.lock,
    dependencyFingerprint: await canonicalHash([]),
    scope: { min: [-2, 0, -2], max: [2, 2, 2] },
    reads: [],
    budget: { bytes: 32768, triangles: 4096, work: 128 },
    feature: "test-frame",
  };
  return {
    open,
    input,
    control: { signal: new AbortController().signal },
    frameType,
    aperturePart: central,
  };
}
