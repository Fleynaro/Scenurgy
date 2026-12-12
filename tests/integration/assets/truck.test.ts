import { axisHit, draws } from "./starship-probes";
import { createHash } from "node:crypto";

import { expect, it } from "vitest";
import { AssetRegistry } from "@scenurgy/asset-runtime";
import { composePoses, validateBuiltAsset } from "@scenurgy/asset-sdk";
import type {
  AssetConstruction,
  BuiltAsset,
  LocalPose,
  PreparedAsset,
  ProviderData,
} from "@scenurgy/asset-sdk";
import { trucksManifest, linkTruck } from "@scenurgy/vehicles-pack/trucks";

import {
  canonicalHash,
  canonicalJson,
  loadCatalog,
  parseDurableId,
  parseLocalId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import { linkWorkerAssetRegistry } from "../../../apps/client/assets/committed/worker-asset-registry";

const provider = "trucks:modularTruck",
  type = "trucks:Truck",
  design = "trucks:freight-v1";
const scope = { setting: "test:street" };
const budget = { work: 128, triangles: 250000, bytes: 16 * 1024 * 1024 };
const control = { signal: new AbortController().signal };

/** @returns A registry linked to the real pack and a completely unrelated
 * test setting. The pack should not need a named gallery preset, a particular
 * production setting or an app-owned rule to become eligible. */
async function fixture() {
  const pin = {
    namespace: trucksManifest.namespace,
    version: trucksManifest.version,
    digest: await canonicalHash(trucksManifest),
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
    [pin.digest, canonicalJson(trucksManifest)],
    [site.digest, canonicalJson(setting)],
  ] as const);
  const catalog = await loadCatalog([pin, site], {
    read: (requested) => {
      const value = sources.get(requested.digest);
      return Promise.resolve(value === undefined ? undefined : new TextEncoder().encode(value));
    },
  });
  const registry = new AssetRegistry(catalog, [linkTruck(pin)]);
  const operation = registry.open(type, provider, scope);
  const frame = parseDurableId("fixture:street", "");
  const token = {
    world: frame,
    timeline: frame,
    session: frame,
    revision: 0,
    writerEpoch: 1,
    branch: parseLocalId("base", ""),
    job: parseLocalId("truck", ""),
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
      throw Error("Truck preparation failed: " + JSON.stringify(result));
    return result.value;
  }
  /** @param prepared - Registry-approved preparation. @param level - Requested representation.
   * @returns SDK-verified buffers after checking the actual job budget and slot coverage. */
  async function build(prepared: PreparedAsset, level: number) {
    const result = await operation.build({ prepared, level, budget, token }, control);
    if (result.kind !== "Witness") throw Error("Truck build failed: " + JSON.stringify(result));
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

/** @param built - Validated transfer buffers. @returns Bitwise fingerprint including normals. */
function fingerprint(built: BuiltAsset) {
  const h = createHash("sha256");
  for (const m of built.geometry) h.update(m.positions).update(m.indices).update(m.normals);
  return h.digest("hex");
}
/** @param c - Prepared assembly. @param built - Live surfaces at one level.
 * Verify actual ground tangencies per tyre, including the inner dual and
 * lifted wheels. Test separate contact poses against indexed surface vertices.
 * Use Z extents only on the motor unit, whose local frame is unrotated. */
function inspect(c: AssetConstruction, built: BuiltAsset) {
  const slots = new Map(c.slots.map((s) => [s.id, s]));
  const rubber = new Map<string, number>();
  let cab = Infinity,
    body = -Infinity,
    reads = 0;
  for (const batch of built.geometry)
    for (const run of batch.surfaces) {
      const slot = slots.get(run.slot);
      if (!slot) throw Error("Unattributed surface");
      const id = slot.part,
        tread = id.endsWith(".tyre.tread"),
        coach = id.startsWith("truck.cab."),
        load = id.startsWith("truck.body.");
      if (!tread && !coach && !load) continue;
      let bottom = Infinity;
      for (let j = run.firstIndex; j < run.firstIndex + run.indexCount; j++) {
        const at = 3 * (batch.indices[j] ?? -1);
        const y = batch.positions[at + 1] ?? NaN,
          z = batch.positions[at + 2] ?? NaN;
        if (tread) bottom = Math.min(bottom, y);
        if (coach) cab = Math.min(cab, z);
        if (load) body = Math.max(body, z);
      }
      if (tread)
        rubber.set(id.slice(0, -6), Math.min(bottom, rubber.get(id.slice(0, -6)) ?? Infinity));
      reads++;
    }
  expect(reads).toBeGreaterThan(10);
  // The wheel arches are part of the cab and may extend under the bed of
  // short trucks. This test uses an unrotated day cab and clear bed gap.
  if (body !== -Infinity) expect(body).toBeLessThan(cab);
  expect(rubber.size).toBe(c.parts.filter((a) => a.type === "trucks:Tyre").length);
  for (const [wheel, y] of rubber) {
    const support = c.supports.find((s) => s.part === wheel);
    if (support) {
      expect(y).toBeCloseTo(0, 5);
      expect(absolute(c, wheel, support.pose)[1]).toBeCloseTo(y, 5);
    } else expect(y).toBeGreaterThan(0.02);
  }
}
it("links truck pins and preserves tyre, articulation and material evidence across all levels", async () => {
  const f = await fixture();
  const linked = await linkWorkerAssetRegistry(f.catalog, control.signal);
  expect(linked.discover(type, scope)).toMatchObject([
    { availability: "Linked", symbol: { id: provider, outputs: [type] } },
  ]);
  const params = {
    design,
    axles: 4,
    drivenAxles: 2,
    liftAxle: true,
    dual: true,
    rimStyle: "spoke",
    rimVents: 5,
    tread: "quarry",
    trailerCount: 2,
    trailerBody: "tanker",
    secondBody: "logging",
    secondCargo: "logs",
    trailerAngle: 32,
    secondAngle: -32,
    scale: 1.15,
  };
  const recipe = await f.prepare(params);
  const c = recipe.construction;
  expect((await f.prepare(params)).digest).toBe(recipe.digest);
  const defined = new Set<string>(trucksManifest.symbols.map((s) => s.id));
  for (const part of c.parts) expect(defined.has(part.type), part.type).toBe(true);
  for (const s of c.slots)
    if (!defined.has(s.appearance) || !defined.has(s.substance))
      throw Error("Missing slot vocabulary " + s.id);
  expect(
    c.slots.some((s) => s.part === "truck.cab.screen.pane0" && s.optical.kind === "transmissive"),
  ).toBe(true);
  for (const [parent, child] of [
    ["truck", "trailer1"],
    ["trailer1", "trailer2"],
  ] as const) {
    const endpoints = [parent + ".chassis.socket", child + ".chassis.pin"].map((id) => {
      const port = c.attachments.find((a) => a.id === id);
      if (!port) throw Error("Missing coupling");
      return absolute(c, port.part, port.pose);
    });
    const [a, b] = endpoints;
    if (!a || !b) throw Error("Unpaired hitch");
    expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])).toBeLessThan(1e-8);
  }
  let tris = Infinity,
    bytes = Infinity;
  for (const level of [0, 1, 2]) {
    const built = await f.build(recipe, level);
    const stats = validateBuiltAsset(recipe, built);
    expect(stats.triangles).toBeLessThan(tris);
    expect(stats.bytes).toBeLessThan(bytes);
    expect(built.geometry.length).toBeLessThanOrEqual(36);
    expect(stats.bounds?.min[1]).toBeCloseTo(0, 5);
    inspect(c, built);
    tris = stats.triangles;
    bytes = stats.bytes;
    expect(fingerprint(await f.build(recipe, level))).toBe(fingerprint(built));
  }
}, 90000);

it("resolves a raked crew cab, checks the bed gap and fails closed on stale or exhausted builds", async () => {
  const f = await fixture();
  const recipe = await f.prepare({
    cabStyle: "streamlined",
    cabLength: 4.7,
    hoodLength: 1.25,
    cabWidth: 96,
    width: 3.45,
    cabHeight: 2.1,
    doors: "four",
    doorWidth: 7,
    pillarWidth: 24,
    cornerRadius: 40,
    glassBow: 46,
    windscreen: 95,
    roofTaper: 74,
    bodyKind: "van",
    sideDoor: true,
  });
  inspect(recipe.construction, await f.build(recipe, 0));
  const request = { prepared: recipe, level: 0, token: f.input.token, budget };
  await expect(
    f.operation.build({ ...request, prepared: { ...recipe, digest: "b".repeat(64) } }, control),
  ).rejects.toThrow();
  expect(
    await f.operation.build({ ...request, budget: { ...budget, triangles: 10 } }, control),
  ).toMatchObject({ kind: "Unknown", reason: "BudgetExceeded" });
  await expect(f.operation.build(request, { signal: AbortSignal.abort() })).rejects.toThrow();
}, 30000);

it("picks separate tank bands, door skins and transmissive panes without seeing hidden cards", async () => {
  const f = await fixture();
  const recipe = await f.prepare({
    bodyKind: "tanker",
    tankBands: 3,
    bodyLength: 5.4,
    bodyHeight: 2.25,
    tankStripe: true,
  });
  for (const level of [0, 1, 2]) {
    const mesh = await f.build(recipe, level);
    const runs = draws(recipe, mesh);
    // Probe at the equator of the tank. The centre band is halfway along
    // the symmetric domes. An adjacent ray reaches the actual stripe.
    const z = -2.35 - 0.28 - 5.4 / 2,
      y = 1.18 + 0.14 + 0.12 + (2.25 - 0.12) / 2;
    for (const side of [-1, 1] as const) {
      expect(axisHit(runs, y, z, 0, side)?.part).toBe("truck.body.tank.hoop1");
      expect(axisHit(runs, y, z + 0.3, 0, side)).toMatchObject({
        part: "truck.body.tank",
        appearance: "trucks:finish-accent",
      });
      const door = "truck.cab." + (side === 1 ? "right" : "left") + ".frontDoor";
      expect(axisHit(runs, 1.66, -0.76, 0, side)?.part).toBe(door);
      expect(axisHit(runs, 2.53, -0.82, 0, side)).toMatchObject({
        part: door + ".glass",
        appearance: "trucks:finish-glass",
      });
    }
  }
}, 30000);
