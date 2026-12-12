import { expect, it } from "vitest";
import { AssetRegistry, NoProvider } from "@scenurgy/asset-runtime";
import {
  composePoses,
  decodeAssetRecipeRecord,
  rotateVector,
  validatePreparedAsset,
} from "@scenurgy/asset-sdk";
import type {
  AssetConstruction,
  BuiltAsset,
  LocalPose,
  PreparedAsset,
  ProviderData,
} from "@scenurgy/asset-sdk";
import {
  buildingsManifest,
  legacyBuildingsManifest1_0,
  legacyHousesManifest1_0,
  legacyHousesManifest1_1,
  linkHouse,
} from "@scenurgy/buildings-pack";
import {
  canonicalHash,
  canonicalJson,
  loadCatalog,
  parseDurableId,
  parseLocalId,
  parseWorldSeed,
  type Vec3,
} from "@scenurgy/contracts";
import { linkWorkerAssetRegistry } from "../../../apps/client/assets/committed/worker-asset-registry";
import { axisHit, draws, extents, geometryDigest, triangleCount } from "./starship-probes";

const provider = "buildings:houses";
const output = "buildings:House";
const scope = { setting: "district:neighbourhood" };
const budget = { work: 128, triangles: 50000, bytes: 8 * 1024 * 1024 };
const control = { signal: new AbortController().signal };

/**
 * @param manifest - Exact installed edition, including historical catalog tests.
 * @returns Independent setting and fresh production registry backed by canonical manifest data.
 * The fixture has no prior house recipe, gallery presets, user state or cached geometry.
 */
async function fixture(manifest = buildingsManifest) {
  const pin = {
    namespace: manifest.namespace,
    version: manifest.version,
    digest: await canonicalHash(manifest),
  };
  const setting = {
    schemaVersion: 1,
    namespace: "district",
    version: "1.0.0",
    dependencies: [pin],
    symbols: [{ id: scope.setting, kind: "setting", label: "Residential test district" }],
  };
  const district = {
    namespace: setting.namespace,
    version: setting.version,
    digest: await canonicalHash(setting),
  };
  const sources = new Map([
    [pin.digest, canonicalJson(manifest)],
    [district.digest, canonicalJson(setting)],
  ] as const);
  const catalog = await loadCatalog([pin, district], {
    read: (requested) => {
      const source = sources.get(requested.digest);
      return Promise.resolve(source === undefined ? undefined : new TextEncoder().encode(source));
    },
  });
  const registry = new AssetRegistry(catalog, [linkHouse(pin)]);
  const operation =
    manifest.namespace === "houses"
      ? registry.open("houses:House", "houses:residential", scope)
      : registry.open(output, provider, scope);
  const frame = parseDurableId("fixture:parcel", "");
  const token = {
    world: frame,
    timeline: frame,
    session: frame,
    revision: 0,
    writerEpoch: 1,
    branch: parseLocalId("initial", ""),
    job: parseLocalId("dwelling", ""),
  };
  const input = {
    frame,
    token,
    budget,
    catalog: catalog.lock,
    seed: parseWorldSeed(1729),
    feature: "district/lot/dwelling",
    reads: [],
    dependencyFingerprint: await canonicalHash([]),
    params: {},
    scope: { min: [-32, -4, -32], max: [32, 56, 32] } as const,
  };
  /** @param params - Sparse public pins. @param seed - Stable World variation.
   * @returns A recipe after installation, data, catalog and SDK checks. */
  async function prepare(params: ProviderData = {}, seed = 1729) {
    const result = await operation.prepare(
      { ...input, params, seed: parseWorldSeed(seed) },
      control,
    );
    if (result.kind !== "Witness") throw Error("No house preparation " + JSON.stringify(result));
    return result.value;
  }
  /** @param prepared - Registry-approved data, possibly cold restored.
   * @param level - Requested visual level.
   * @returns Actual transferable geometry, validated against construction and host budgets. */
  async function build(prepared: PreparedAsset, level: number) {
    const result = await operation.build({ prepared, level, token, budget }, control);
    if (result.kind !== "Witness") throw Error("No house geometry " + JSON.stringify(result));
    return result.value;
  }
  return { catalog, pin, registry, operation, input, prepare, build };
}

/**
 * @param c - Validated, acyclic part tree in the job recipe.
 * @returns The owner-local to asset transform for a collider, support or attachment.
 * The cache is local to one construction and cannot mask a stale replay transform.
 */
function poses(c: AssetConstruction) {
  const parts = new Map(c.parts.map((part) => [String(part.id), part]));
  const cache = new Map<string, LocalPose>();
  /** @param id - Current part key. @returns Absolute pose after composing the ancestry. */
  function absolute(id: string): LocalPose {
    const previous = cache.get(id);
    if (previous) return previous;
    const part = parts.get(id);
    if (!part) throw Error("Unbound owner " + id);
    const pose = part.parent ? composePoses(absolute(part.parent), part.pose) : part.pose;
    cache.set(id, pose);
    return pose;
  }
  return absolute;
}

/**
 * @param c - Physical construction independent of the resident visual level.
 * @returns Point-in-solid probe in asset metres. Invert each rigid transform by subtracting
 * translation and applying the conjugate quaternion. Testing centres or world-aligned hulls
 * alone would miss an offset contact box or overstate an inclined roof's occupied space.
 */
function occupants(c: AssetConstruction) {
  const absolute = poses(c);
  const boxes = c.colliders.flatMap((collider) => {
    if (collider.response !== "solid") return [];
    if (collider.shape.kind !== "box") throw Error("Unhandled residential collider");
    const {
      position,
      rotation: [x, y, z, w],
    } = composePoses(absolute(collider.part), collider.pose);
    return [
      {
        part: collider.part,
        position,
        inverse: [-x, -y, -z, w] as const,
        size: collider.shape.size,
      },
    ];
  });
  return (point: Vec3) =>
    boxes
      .filter(({ position, inverse, size }) => {
        const local = rotateVector(
          [point[0] - position[0], point[1] - position[1], point[2] - position[2]],
          inverse,
        );
        return (
          Math.abs(local[0]) <= size[0] / 2 &&
          Math.abs(local[1]) <= size[1] / 2 &&
          Math.abs(local[2]) <= size[2] / 2
        );
      })
      .map((box) => box.part);
}

/**
 * @param result - One host-verified worker product.
 * @returns Actual retained buffer capacity in bytes, charging each backing store only once.
 */
function bytes(result: BuiltAsset): number {
  const buffers = new Set<ArrayBufferLike>();
  for (const mesh of result.geometry) {
    buffers.add(mesh.positions.buffer).add(mesh.normals.buffer).add(mesh.indices.buffer);
    if (mesh.mapping.kind === "uv0") buffers.add(mesh.mapping.uv.buffer);
  }
  return [...buffers].reduce((total, buffer) => total + buffer.byteLength, 0);
}

it("discovers the residential provider in an independent district and its bundled worker", async () => {
  const { catalog, pin, registry, prepare } = await fixture();
  const offer = [{ availability: "Linked", symbol: { id: provider, outputs: [output] } }];
  expect(registry.discover(output, scope)).toMatchObject(offer);
  const worker = await linkWorkerAssetRegistry(catalog, control.signal);
  expect(worker.discover(output, scope)).toMatchObject(offer);
  expect(() => registry.open("buildings:WindowPane", provider, scope)).toThrow(NoProvider);
  expect(
    () => new AssetRegistry(catalog, [linkHouse({ ...pin, digest: "0".repeat(64) })]),
  ).toThrow();
  const recipe = await prepare();
  expect(recipe).toMatchObject({
    provider,
    packageDigest: pin.digest,
    parameters: { interior: true },
  });
  if (!("variation" in recipe) || typeof recipe.variation !== "number")
    throw Error("Expected numeric house variation");
  expect(Number.isInteger(recipe.variation)).toBe(true);
  expect(recipe.variation).toBeGreaterThanOrEqual(0);
  expect(recipe.variation).toBeLessThanOrEqual(0xffffffff);
  const c = recipe.construction;
  expect(c.body.kind).toBe("static");
  expect(c.parts.find((p) => p.id === "house")).toMatchObject({ type: output });
  for (const id of new Set(c.parts.map((p) => p.type)))
    expect(catalog.resolve(id, "type", scope, "").id).toBe(id);
  const values = new Set([
    ...c.slots.flatMap((s) => [s.substance, s.appearance]),
    ...c.attachments.map((a) => a.contract),
    ...c.supports.map((s) => s.contract),
  ]);
  for (const id of values) expect(catalog.resolve(id, "value", scope, "").id).toBe(id);
}, 15000);

it("measures residential glazing and entrance clearance across three levels", async () => {
  const { prepare, build } = await fixture();
  // The medium and far views omit room detail. Neither may fill an open threshold or
  // change the entrance contract, optical boundaries or contact data of the near house.
  const p = {
    width: 12.4,
    depth: 10.8,
    floors: 2,
    plinth: 0.36,
    doorWidth: 1.35,
    storeyHeight: 3.05,
    interior: true,
    porch: 0,
    balcony: 0,
    annex: "garage",
    russian: 0.64,
    scifi: 0.56,
    gothic: 0.52,
  };
  const recipe = await prepare(p);
  const c = recipe.construction;
  const entrance = c.attachments.find((a) => a.id === "entrance");
  const site = c.supports.find((s) => s.id === "site");
  if (!entrance || !site) throw Error("Required architectural port missing");
  const absolute = poses(c);
  expect(composePoses(absolute(entrance.part), entrance.pose).position).toEqual([
    0,
    p.plinth,
    p.depth / 2,
  ]);
  expect(site).toMatchObject({ mode: "requiresSupport", required: true });
  const contact = composePoses(absolute(site.part), site.pose).position;
  const hit = occupants(c);
  const immutable = await canonicalHash(c.colliders);
  // Test off-centre shoulder and eye stations inside and either side of the wall.
  // The inward face is 240 mm from the outer reveal. Floating-point tolerances
  // are much smaller than the 25 mm margin inside either jamb.
  for (const x of [0, 0.025 - p.doorWidth / 2, p.doorWidth / 2 - 0.025])
    for (const dy of [0.08, 1.45, 2.09])
      for (const dz of [-0.32, -0.11, 0.08])
        expect(hit([x, p.plinth + dy, p.depth / 2 + dz])).toEqual([]);
  expect(hit([0, p.plinth - 0.03, 0])).toContain("base");
  expect(c.lods.map((l) => l.level)).toEqual([0, 1, 2]);
  const pane = c.parts.find(
    (part) => part.type === "buildings:WindowPane" && part.id.startsWith("front.f0."),
  );
  if (!pane?.parent) throw Error("No individual street pane");
  const slot = c.slots.find((s) => s.part === pane.id);
  if (slot?.optical.kind !== "transmissive") throw Error("Street glass lost optical transmission");
  expect(slot.optical.transmittance).toBeGreaterThan(0);
  expect(slot.optical.transmittance).toBeLessThan(1);
  const frame = pane.parent + ".frame";
  expect(c.slots.find((s) => s.part === frame)?.optical.kind).toBe("opaque");
  let triangles = Infinity,
    storage = Infinity;
  for (const lod of c.lods) {
    expect(lod.ports).toEqual(expect.arrayContaining([entrance.id, site.id]));
    const built = await build(recipe, lod.level);
    const surfaces = draws(recipe, built);
    expect(new Set(surfaces.map((s) => s.part))).toEqual(new Set(lod.exactParts));
    expect(triangleCount(built)).toBeLessThan(triangles);
    expect(bytes(built)).toBeLessThan(storage);
    triangles = triangleCount(built);
    storage = bytes(built);
    expect(triangles).toBeLessThanOrEqual(Math.min(budget.triangles, lod.maxTriangles));
    expect(storage).toBeLessThanOrEqual(Math.min(budget.bytes, lod.maxBytes));
    expect(await canonicalHash(c.colliders)).toBe(immutable);
    const base = surfaces.filter((s) => s.part === "base");
    expect(extents(base, 1)[0]).toBeCloseTo(contact[1], 5);
    expect(extents(base, 1)[1]).toBeCloseTo(p.plinth, 5);
    // Derive the ray from actual indexed glass, then intersect every competing surface.
    // The first pane's lower half avoids decorative tracery at the top of the window.
    const glass = surfaces.filter((s) => s.part === pane.id);
    const [x0, x1] = extents(glass, 0),
      [y0, y1] = extents(glass, 1),
      [z0, z1] = extents(glass, 2);
    const x = x0 + 0.43 * (x1 - x0),
      y = y0 + 0.39 * (y1 - y0);
    expect(axisHit(surfaces, x, y, 2, 1)).toMatchObject({
      part: pane.id,
      appearance: slot.appearance,
    });
    expect(axisHit(surfaces, x0 - 0.024, y, 2, 1)?.part).toBe(frame);
    expect(hit([x, y, (z0 + z1) / 2])).toContain(pane.id);
    // Reverse the ray from inside. A decorative pane pasted on solid wall cannot pass.
    expect(axisHit(surfaces, x, y, 2, -1, p.depth / 2 - 0.25)?.part).toBe(pane.id);
    const view = axisHit(surfaces, 0.11, p.plinth + 1.57, 2, 1);
    expect(view?.height ?? -Infinity).toBeLessThan(p.depth / 2 - 0.32);
    expect(axisHit(surfaces, -p.doorWidth / 2 - 0.05, p.plinth + 1.57, 2, 1)?.part).toBe(
      "front.f0.door.frame",
    );
  }
  // Negative control with the same building shell. The closed leaf must stop both probes.
  const closed = await prepare({ ...p, interior: false });
  const leaf = "front.f0.door.leaf";
  expect(closed.construction.attachments.some((a) => a.id === "entrance")).toBe(false);
  expect(occupants(closed.construction)([0, p.plinth + 1.57, p.depth / 2 - 0.065])).toContain(leaf);
  const outside = draws(closed, await build(closed, 2));
  expect(axisHit(outside, 0.11, p.plinth + 1.57, 2, 1)?.part).toBe(leaf);
}, 15000);

it("replays durable construction in a cold registry and rejects a forged variation", async () => {
  const original = await fixture();
  const pins = {
    interior: false,
    cladding: "wood",
    abandonment: 0.42,
    medieval: 0.33,
    glazing: 0.81,
    shutters: 0.75,
  };
  const recipe = await original.prepare(pins);
  const before = geometryDigest(await original.build(recipe, 0));
  const fresh = await fixture();
  const detached = validatePreparedAsset(
    decodeAssetRecipeRecord(JSON.parse(JSON.stringify(recipe))),
  );
  expect((await fresh.prepare(pins)).digest).toBe(recipe.digest);
  expect(geometryDigest(await fresh.build(detached, 0))).toBe(before);
  expect(geometryDigest(await fresh.build(await fresh.prepare(pins, 911), 0))).not.toBe(before);
  const tampered = { ...detached, variation: -1 };
  await expect(fresh.build(tampered, 0)).rejects.toMatchObject({ code: "InvalidAsset" });
}, 15000);

it("distinguishes invalid residential pins from scope, cancellation and resource failures", async () => {
  const { operation, input, prepare } = await fixture();
  for (const params of [
    { glazing: 1.1 },
    { floors: 1.5 },
    { cladding: "foam" },
    { interior: 0 },
    { unknownStyle: true },
  ]) {
    await expect(operation.prepare({ ...input, params }, control)).rejects.toMatchObject({
      code: "InvalidAsset",
    });
  }
  await expect(
    operation.prepare({ ...input, scope: { min: [-1, -1, -1], max: [1, 1, 1] } }, control),
  ).resolves.toMatchObject({ kind: "RejectedAssignment" });
  const prepared = await prepare({ floors: 1, interior: false });
  const request = { prepared, level: 0, budget, token: input.token };
  const denied = { kind: "Unknown", reason: "BudgetExceeded" };
  for (const key of ["work", "triangles", "bytes"]) {
    const limited = { ...budget, [key]: 0 };
    await expect(operation.prepare({ ...input, budget: limited }, control)).resolves.toMatchObject(
      denied,
    );
    await expect(operation.build({ ...request, budget: limited }, control)).resolves.toMatchObject(
      denied,
    );
  }
  for (const level of [-1, 0.5, 3])
    await expect(operation.build({ ...request, level }, control)).resolves.toMatchObject({
      kind: "Unknown",
      reason: "Unsupported",
    });
  const cancelled = { signal: AbortSignal.abort() };
  await expect(operation.prepare(input, cancelled)).rejects.toMatchObject({ name: "AbortError" });
  await expect(operation.build(request, cancelled)).rejects.toMatchObject({ name: "AbortError" });
}, 15000);

it("keeps the pre-move catalog digests of both published house editions", async () => {
  // Captured from the original pack before changing any imports or symbol ownership.
  expect(await canonicalHash(legacyHousesManifest1_0)).toBe(
    "64259f0b6da51a446f75aadb67244bbe5bf53633ea0933485910c58850c63c88",
  );
  expect(await canonicalHash(legacyHousesManifest1_1)).toBe(
    "63f180195033e03f1b45db68c6cd25c76bf363728ebc63969acd505e8fd37c40",
  );
});

it("keeps the original pinned silhouette while mixing new frontage features in a cold worker", async () => {
  const pins = {
    width: 9.2,
    depth: 13.3,
    floors: 2,
    modern: 0.83,
    scifi: 0.73,
    gothic: 0.64,
    roof: "flat",
    terraceWidth: 1,
    interior: true,
    roomsPerFloor: 2,
  };
  for (const edition of [
    legacyHousesManifest1_0,
    legacyHousesManifest1_1,
    legacyBuildingsManifest1_0,
    buildingsManifest,
  ]) {
    const { prepare, catalog, input, build } = await fixture(edition);
    const recipe = await prepare(pins);
    const worker = await linkWorkerAssetRegistry(catalog, control.signal);
    const legacy = edition.namespace === "houses";
    const op = legacy
      ? worker.open("houses:House", "houses:residential", scope)
      : worker.open(output, provider, scope);
    expect(recipe.provider).toBe(legacy ? "houses:residential" : provider);
    const extended = edition !== legacyHousesManifest1_0;
    for (const level of [0, 1, 2]) {
      const rendered = await op.build(
        { prepared: recipe, level, budget, token: input.token },
        control,
      );
      if (rendered.kind !== "Witness") throw Error("Cannot restore house edition");
      expect(geometryDigest(rendered.value)).toBe(geometryDigest(await build(recipe, level)));
      const surfaces = draws(recipe, rendered.value);
      const ids = new Set(surfaces.map((s) => s.part));
      for (const id of ["buttress1.spire", "roof.vent1", "balcony.apron", "roof.shade"])
        expect(ids.has(id)).toBe(extended);
      expect(ids.has("roof.vent1.fin0")).toBe(extended && level < 2);
      if (!extended) continue;
      // A ray above the coping cuts the pyramid, independently of its winding or
      // the broad side of the house. Probe a separate band of the cedar apron too.
      const point = surfaces.filter((s) => s.part === "buttress1.spire");
      const [lo, hi] = extents(point, 1);
      expect(axisHit(surfaces, pins.width / 2 + 0.08, (lo + hi) / 2, 2, 1)?.part).toBe(
        "buttress1.spire",
      );
      expect(axisHit(surfaces, 0, 3.94, 2, 1)?.part).toMatch(/^balcony\.apron/);
    }
  }
}, 30000);
