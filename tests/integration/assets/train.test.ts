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
import {
  trainsManifest,
  linkTrain,
  buildConsist,
  kinds,
  planTrain,
  fabricate,
  Pen,
} from "@scenurgy/vehicles-pack/trains";

import {
  canonicalHash,
  canonicalJson,
  loadCatalog,
  parseDurableId,
  parseLocalId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import { linkWorkerAssetRegistry } from "../../../apps/client/assets/committed/worker-asset-registry";

const provider = "trains:rollingStock",
  type = "trains:Train",
  design = "trains:consist-v1";
const scope = { setting: "test:street" };
const budget = { work: 128, triangles: 250000, bytes: 16 * 1024 * 1024 };
const control = { signal: new AbortController().signal };

/** @returns A registry linked to the real pack and a completely unrelated
 * test setting. The pack should not need a named gallery preset, a particular
 * production setting or an app-owned rule to become eligible. */
async function fixture() {
  const pin = {
    namespace: trainsManifest.namespace,
    version: trainsManifest.version,
    digest: await canonicalHash(trainsManifest),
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
    [pin.digest, canonicalJson(trainsManifest)],
    [site.digest, canonicalJson(setting)],
  ] as const);
  const catalog = await loadCatalog([pin, site], {
    read: (requested) => {
      const value = sources.get(requested.digest);
      return Promise.resolve(value === undefined ? undefined : new TextEncoder().encode(value));
    },
  });
  const registry = new AssetRegistry(catalog, [linkTrain(pin)]);
  const operation = registry.open(type, provider, scope);
  const frame = parseDurableId("fixture:street", "");
  const token = {
    world: frame,
    timeline: frame,
    session: frame,
    revision: 0,
    writerEpoch: 1,
    branch: parseLocalId("base", ""),
    job: parseLocalId("train", ""),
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
      throw Error("Train preparation failed: " + JSON.stringify(result));
    return result.value;
  }
  /** @param prepared - Registry-approved preparation. @param level - Requested representation.
   * @returns SDK-verified buffers after checking the actual job budget and slot coverage. */
  async function build(prepared: PreparedAsset, level: number) {
    const result = await operation.build({ prepared, level, budget, token }, control);
    if (result.kind !== "Witness") throw Error("Train build failed: " + JSON.stringify(result));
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

/** @param mesh - Render output. @returns Fingerprint of corner order and lighting frames. */
function fingerprint(mesh: BuiltAsset) {
  const hash = createHash("sha256");
  for (const b of mesh.geometry) hash.update(b.positions).update(b.normals).update(b.indices);
  return hash.digest("hex");
}
it("links rail recipes and verifies contact tangency, optical identity and all levels", async () => {
  const f = await fixture();
  const linked = await linkWorkerAssetRegistry(f.catalog, control.signal);
  expect(linked.discover(type, scope)).toMatchObject([
    { availability: "Linked", symbol: { id: provider, outputs: [type] } },
  ]);
  const pins = {
    design,
    kind: "tram",
    groupA: "coach",
    tail: "tram",
    alignment: "left",
    member: 1,
    carLength: 17,
    gap: 0.45,
    gangway: "articulated",
  };
  const prepared = await f.prepare(pins);
  expect((await f.prepare(pins)).digest).toBe(prepared.digest);
  const c = prepared.construction;
  const ids = new Set<string>(trainsManifest.symbols.map((s) => s.id));
  for (const part of c.parts) expect(ids.has(part.type), part.type).toBe(true);
  for (const slot of c.slots)
    if (!ids.has(slot.appearance) || !ids.has(slot.substance))
      throw Error("Unregistered " + slot.id);
  expect(c.slots.some((s) => s.optical.kind === "transmissive")).toBe(true);
  expect(c.attachments.some((s) => s.contract === "trains:seat")).toBe(true);
  expect(c.attachments.some((s) => s.contract === "trains:entry")).toBe(true);
  expect(c.supports).toHaveLength(8);
  let bytes = Infinity,
    triangles = Infinity;
  for (const level of [0, 1, 2]) {
    const built = await f.build(prepared, level);
    const report = validateBuiltAsset(prepared, built);
    expect(report.bytes).toBeLessThan(bytes);
    expect(report.triangles).toBeLessThan(triangles);
    bytes = report.bytes;
    triangles = report.triangles;
    const owners = new Map(c.slots.map((s) => [s.id, s.part]));
    for (const port of c.supports) {
      const [x, y, z] = absolute(c, port.part, port.pose);
      expect(y).toBeCloseTo(0, 6);
      let bottom = Infinity;
      for (const b of built.geometry)
        for (const r of b.surfaces)
          if (owners.get(r.slot) === port.part)
            for (let j = r.firstIndex; j < r.firstIndex + r.indexCount; j++) {
              const i = (b.indices[j] ?? -1) * 3;
              // The two bottom rim vertices straddle the centre of the patch.
              if (
                Math.hypot((b.positions[i] ?? Infinity) - x, (b.positions[i + 2] ?? Infinity) - z) <
                0.071
              )
                bottom = Math.min(bottom, b.positions[i + 1] ?? Infinity);
            }
      expect(bottom).toBeCloseTo(y, 5);
    }
    if (level === 2)
      expect(fingerprint(await f.build(structuredClone(prepared), level))).toBe(fingerprint(built));
  }
}, 60000);
it("streams heterogeneous stock through the registry and fences bad demands", async () => {
  const f = await fixture();
  const params = {
    groups: [
      {
        cars: [
          { kind: "shunter" },
          { kind: "hopper", level: 2 },
          { kind: "sleeper", reverse: true },
        ],
      },
    ],
    path: {
      kind: "path",
      vertices: [
        [3, 11],
        [3, -17],
        [10, -80],
      ],
    },
  } as const;
  const order: number[] = [];
  const aborted = new AbortController();
  for await (const next of buildConsist(f.operation, { ...f.input, params }, control, (car) =>
    car.index ? 1 : 0,
  )) {
    if (next.kind !== "Witness") throw Error(next.kind);
    const { car, prepared, built } = next.value;
    expect(prepared.construction.parts[1]?.id).toBe(car.id);
    order.push(built.level);
  }
  expect(order).toEqual([0, 2, 1]);
  const prepared = await f.prepare({ kind: "flatbed" });
  const request = { prepared, token: f.input.token, level: 0, budget: { ...budget, triangles: 1 } };
  expect(await f.operation.build(request, control)).toEqual({
    kind: "Unknown",
    reason: "BudgetExceeded",
  });
  await expect(
    f.operation.build({ ...request, prepared: { ...prepared, digest: "a".repeat(64) } }, control),
  ).rejects.toThrow();
  await expect(f.prepare({ kind: "boxcar", member: 1 })).rejects.toThrow();
  aborted.abort();
  await expect(
    buildConsist(f.operation, { ...f.input, params }, { signal: aborted.signal }).next(),
  ).rejects.toThrow();
}, 60000);
it("reduces all rail stock families without changing the requested occurrence", () => {
  const ids = new Set<string>(trainsManifest.symbols.map((s) => s.id));
  for (const kind of kinds) {
    const [member] = planTrain({ kind });
    if (!member) throw Error("Missing " + kind);
    const cars = fabricate(member);
    for (const frame of cars)
      for (const part of frame.parts)
        if (!ids.has("trains:" + part.type)) throw Error("Missing vocabulary " + part.type);
    let previous = Infinity;
    for (const level of [0, 1, 2]) {
      const batches = new Pen(level).render(cars);
      if (!batches) throw Error("No geometry");
      const count = batches.reduce((a, b) => a + b.indices.length / 3, 0);
      expect(count, kind).toBeGreaterThan(0);
      expect(count, kind).toBeLessThan(previous);
      previous = count;
    }
  }
}, 30000);
