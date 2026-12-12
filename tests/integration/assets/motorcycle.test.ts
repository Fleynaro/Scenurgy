import { expect, it } from "vitest";
import { composePoses, sealAssetRecipe, validateBuiltAsset } from "@scenurgy/asset-sdk";
import type { AssetConstruction, LocalPose } from "@scenurgy/asset-sdk";
import { linkWorkerAssetRegistry } from "../../../apps/client/assets/committed/worker-asset-registry";
import { axisHit, draws, extents, geometryDigest } from "./starship-probes";
import type { PreparedAsset, ProviderData } from "@scenurgy/asset-sdk";
import { motorcyclesManifest, design, parameters } from "@scenurgy/vehicles-pack/motorcycles";

import {
  canonicalHash,
  canonicalJson,
  loadCatalog,
  parseDurableId,
  parseLocalId,
  parseWorldSeed,
} from "@scenurgy/contracts";

const provider = "motorcycles:modularMotorcycle",
  type = "motorcycles:Motorcycle";
const scope = { setting: "test:street" };
const budget = { work: 128, triangles: 250000, bytes: 16 * 1024 * 1024 };
const control = { signal: new AbortController().signal };

/** @returns A registry linked to the real pack and a completely unrelated
 * test setting. The pack should not need a named gallery preset, a particular
 * production setting or an app-owned rule to become eligible. */
async function fixture() {
  const pin = {
    namespace: motorcyclesManifest.namespace,
    version: motorcyclesManifest.version,
    digest: await canonicalHash(motorcyclesManifest),
  };
  const setting = {
    schemaVersion: 1,
    namespace: "test",
    version: "1.0.0",
    dependencies: [pin],
    symbols: [{ id: scope.setting, kind: "setting", label: "Street fixture" }],
  };
  const site = {
    namespace: setting.namespace,
    version: setting.version,
    digest: await canonicalHash(setting),
  };
  const sources = new Map([
    [pin.digest, canonicalJson(motorcyclesManifest)],
    [site.digest, canonicalJson(setting)],
  ] as const);
  const catalog = await loadCatalog([pin, site], {
    read: (requested) => {
      const value = sources.get(requested.digest);
      return Promise.resolve(value === undefined ? undefined : new TextEncoder().encode(value));
    },
  });
  const registry = await linkWorkerAssetRegistry(catalog, control.signal);
  const operation = registry.open(type, provider, scope);
  const frame = parseDurableId("fixture:street", "");
  const token = {
    world: frame,
    timeline: frame,
    session: frame,
    revision: 0,
    writerEpoch: 1,
    branch: parseLocalId("base", ""),
    job: parseLocalId("bike", ""),
  };
  const input = {
    frame,
    token,
    budget,
    catalog: catalog.lock,
    seed: parseWorldSeed(1729),
    feature: "street/parking/vehicle",
    reads: [],
    dependencyFingerprint: await canonicalHash([]),
    params: {},
    scope: { min: [-160, -1, -160], max: [160, 80, 160] } as const,
  };
  /** @param params - Complete or sparse public pins. @param seed - Deterministic world seed.
   * @returns A prepared witness, with sealed data checked by the registry. */
  async function prepare(params: ProviderData = {}, seed = 1729) {
    const result = await operation.prepare(
      { ...input, params, seed: parseWorldSeed(seed) },
      control,
    );
    if (result.kind !== "Witness")
      throw Error("Motorcycle preparation failed: " + JSON.stringify(result));
    return result.value;
  }
  /** @param prepared - Registry-approved preparation. @param level - Requested representation.
   * @returns SDK-verified buffers after checking the actual job budget and slot coverage. */
  async function build(prepared: PreparedAsset, level: number) {
    const result = await operation.build({ prepared, level, budget, token }, control);
    if (result.kind !== "Witness")
      throw Error("Motorcycle build failed: " + JSON.stringify(result));
    return result.value;
  }
  return { catalog, pin, registry, operation, input, prepare, build };
}

/** @param c - Construction containing the whole ancestry of the port or collider.
 * @param key - First owner. @param offset - Owner-local contact pose in metres.
 * @returns The attachment origin in asset coordinates after every parent transform. */
function absolute(c: AssetConstruction, key: string, offset: LocalPose) {
  let owner = c.parts.find((p) => p.id === key);
  if (!owner) throw Error("Unbound contact " + key);
  let pose = composePoses(owner.pose, offset);
  while (owner.parent) {
    const parent: string = owner.parent;
    owner = c.parts.find((p) => p.id === parent);
    if (!owner) throw Error("Missing parent of " + key);
    pose = composePoses(owner.pose, pose);
  }
  return pose.position;
}

it("replays a left electric outfit with independent owners, supports and sockets at all motorcycle LODs", async () => {
  const f = await fixture();
  expect(f.registry.discover(type, scope)).toMatchObject([
    { availability: "Linked", symbol: { id: provider } },
  ]);
  // No catalogue example combines a sprung step-through, laced wheels,
  // electric drivetrain and passenger pod on the left of two hard cases.
  const pins = {
    design,
    engine: "electric",
    drive: "belt",
    frame: "stepThrough",
    fork: "springer",
    wheel: "wire",
    wirePairs: 27,
    spare: true,
    sidecar: "left",
    pod: "passenger",
    passenger: true,
    luggage: "hardCases",
    exhaust: "staggered",
    rack: true,
    scale: 1.35,
    numberPlate: true,
    tread: "trail",
  };
  const prepared = await f.prepare(pins),
    c = prepared.construction;
  expect((await f.prepare(pins)).digest).toBe(prepared.digest);
  expect((await f.prepare(pins, 19)).digest).not.toBe(prepared.digest);
  const defined = new Set<string>(motorcyclesManifest.symbols.map((s) => s.id));
  for (const p of c.parts) if (!defined.has(p.type)) throw Error("Unregistered " + p.type);
  for (const slot of c.slots)
    if (!defined.has(slot.appearance) || !defined.has(slot.substance))
      throw Error("Unregistered " + slot.id);
  const count = (name: string) => c.parts.filter((p) => p.type === "motorcycles:" + name).length;
  expect(count("Tyre")).toBe(3);
  expect(count("SpareTyre")).toBe(1);
  expect(count("Spoke")).toBe(3 * 54);
  expect(count("Battery")).toBe(1);
  for (const name of ["Silencer", "ExhaustHeader", "Cylinder", "FillerCap", "FuelTank"])
    expect(count(name), name).toBe(0);
  for (const [name, n] of [
    ["footrest", 2],
    ["handgrip", 2],
    ["rider", 1],
    ["passenger", 2],
    ["cargo", 1],
  ] as const)
    expect(
      c.attachments.filter((a) => a.contract === "motorcycles:" + name),
      name,
    ).toHaveLength(n);
  expect(c.supports).toHaveLength(3);
  const cold = await fixture();
  const detached = structuredClone(prepared);
  let faces = Infinity,
    bytes = Infinity;
  for (const level of [0, 1, 2]) {
    const built = await cold.build(detached, level),
      runs = draws(detached, built),
      stats = validateBuiltAsset(detached, built);
    expect(geometryDigest(await f.build(prepared, level))).toBe(geometryDigest(built));
    expect(stats.triangles).toBeLessThan(faces);
    expect(stats.bytes).toBeLessThan(bytes);
    expect(stats.bounds?.min[1]).toBeCloseTo(0, 5);
    faces = stats.triangles;
    bytes = stats.bytes;
    const seen = new Set(runs.map((r) => r.part));
    expect(seen).toEqual(new Set(c.lods[level]?.exactParts));
    expect(seen.has("bike.lighting.plate.digit0")).toBe(level === 0);
    expect(seen.has("bike.front.rim.spoke47")).toBe(true);
    expect(built.geometry.length).toBeLessThanOrEqual(25);
    expect(
      extents(
        runs.filter((r) => r.part === "bike.pod"),
        0,
      )[1],
    ).toBeLessThan(
      extents(
        runs.filter((r) => r.part === "bike.tail.leftCase"),
        0,
      )[0],
    );
    for (const support of c.supports) {
      const [x, y, z] = absolute(c, support.part, support.pose);
      const tyre = runs.filter((r) => r.part === support.part);
      expect(y).toBeCloseTo(0, 6);
      expect(extents(tyre, 1)[0]).toBeCloseTo(y, 5);
      const [x0, x1] = extents(tyre, 0),
        [z0, z1] = extents(tyre, 2);
      expect((x0 + x1) / 2).toBeCloseTo(x, 5);
      expect((z0 + z1) / 2).toBeCloseTo(z, 5);
    }
  }
}, 30000);
it("picks motorcycle rubber, lens and transparent screen without confusing a hidden fork", async () => {
  const f = await fixture();
  const pins = {
    wheelbase: 1.6,
    frontRadius: 0.31,
    rearRadius: 0.32,
    frontGuard: "none",
    rearGuard: "none",
    tread: "slick",
    screen: "touring",
    screenHeight: 0.45,
    neckHeight: 1,
    screenSlope: 12,
    mirrors: "none",
    headlamp: "round",
    runningLights: false,
    tint: 33,
  };
  const r = await f.prepare(pins),
    pane = r.construction.slots.find((s) => s.part === "bike.cockpit.screen");
  expect(pane?.optical.kind).toBe("transmissive");
  if (pane?.optical.kind === "transmissive")
    expect(pane.optical.transmittance).toBeCloseTo(0.67, 10);
  for (const level of [0, 1, 2]) {
    const ranges = draws(r, await f.build(r, level));
    expect(axisHit(ranges, 0.013, 0.173, 2, 1)).toMatchObject({
      part: "bike.front.tyre",
      appearance: "motorcycles:finish-tyre",
    });
    expect(axisHit(ranges, 0.013, 0.173, 2, -1)).toMatchObject({ part: "bike.rear.tyre" });
    expect(axisHit(ranges, 0.013, 0.945, 2, 1)).toMatchObject({
      part: "bike.lighting.main.lens",
      appearance: "motorcycles:finish-lamp",
    });
    expect(axisHit(ranges, 0.051, 1.26, 2, 1)).toMatchObject({
      part: "bike.cockpit.screen",
      appearance: "motorcycles:finish-glass",
    });
  }
  const bare = await f.prepare({ ...pins, screen: "none", headlamp: "none" });
  const runs = draws(bare, await f.build(bare, 0));
  expect(axisHit(runs, 0.051, 1.26, 2, 1)).toBeUndefined();
  expect(runs.some((r) => r.part === "bike.lighting.main.lens")).toBe(false);
}, 30000);
it("rejects stale motorcycle data, resealed substitutions, cancellation and exhausted leases", async () => {
  const f = await fixture(),
    pins = { engine: "boxer", sidecar: "right", pod: "cargo", passenger: false };
  const prepared = await f.prepare(pins);
  expect(
    prepared.construction.attachments.some((a) => a.contract === "motorcycles:passenger"),
  ).toBe(false);
  const { budget, token } = f.input,
    request = { prepared, token, budget, level: 0 };
  await expect(f.prepare({ design: "trucks:freight-v1" })).rejects.toThrow();
  await expect(
    f.operation.build({ ...request, prepared: { ...prepared, digest: "a".repeat(64) } }, control),
  ).rejects.toThrow();
  const { digest, ...record } = prepared;
  const other = await sealAssetRecipe({
    ...record,
    parameters: { ...parameters(pins), design, sidecar: "left" },
  });
  expect(other.digest).not.toBe(digest);
  await expect(f.build(other, 0)).rejects.toMatchObject({ code: "InvalidAsset" });
  await expect(f.operation.build(request, { signal: AbortSignal.abort() })).rejects.toThrow();
  for (const cap of [{ bytes: 10 }, { triangles: 1 }, { work: 1 }])
    expect(
      await f.operation.build({ ...request, budget: { ...budget, ...cap } }, control),
    ).toMatchObject({ kind: "Unknown", reason: "BudgetExceeded" });
}, 30000);
