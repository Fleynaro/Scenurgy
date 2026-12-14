import { createHash } from "node:crypto";
import { axisHit, draws } from "./starship-probes";
import { expect, it } from "vitest";
import { AssetRegistry, NoProvider } from "@scenurgy/asset-runtime";
import { composePoses, decodeAssetRecipeRecord, validatePreparedAsset } from "@scenurgy/asset-sdk";
import type {
  AssetConstruction,
  BuiltAsset,
  LocalPose,
  PreparedAsset,
  ProviderData,
} from "@scenurgy/asset-sdk";
import { automobilesManifest, linkAutomobile } from "@scenurgy/vehicles-pack";
import gallery from "@scenurgy/vehicles-pack/gallery";
import vehicles from "@scenurgy/vehicles-pack/manifest";
import { defaults, fields, parameters } from "@scenurgy/vehicles-pack/automobiles/parameters";
import {
  defaultCabinDetail,
  readCabinDetail,
} from "../../../asset-packs/vehicles/automobiles/cabin-interior";
import {
  serviceDefaults,
  serviceSettings,
} from "../../../asset-packs/vehicles/automobiles/service-settings";
import {
  canonicalHash,
  canonicalJson,
  loadCatalog,
  parseDurableId,
  parseLocalId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import { linkWorkerAssetRegistry } from "../../../apps/client/assets/committed/worker-asset-registry";

const provider = "automobiles:modernCar",
  type = "automobiles:Car",
  design = "automobiles:road-car-v1";
const scope = { setting: "test:street" };
const budget = { work: 128, triangles: 50000, bytes: 8 * 1024 * 1024 };
const control = { signal: new AbortController().signal };

/** @returns A registry linked to the real pack and a completely unrelated
 * test setting. The pack should not need a named gallery preset, a particular
 * production setting or an app-owned rule to become eligible. */
async function fixture() {
  const pin = {
    namespace: automobilesManifest.namespace,
    version: automobilesManifest.version,
    digest: await canonicalHash(automobilesManifest),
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
    [pin.digest, canonicalJson(automobilesManifest)],
    [site.digest, canonicalJson(setting)],
  ] as const);
  const catalog = await loadCatalog([pin, site], {
    read: (requested) => {
      const value = sources.get(requested.digest);
      return Promise.resolve(value === undefined ? undefined : new TextEncoder().encode(value));
    },
  });
  const registry = new AssetRegistry(catalog, [linkAutomobile(pin)]);
  const operation = registry.open(type, provider, scope);
  const frame = parseDurableId("fixture:street", "");
  const token = {
    world: frame,
    timeline: frame,
    session: frame,
    revision: 0,
    writerEpoch: 1,
    branch: parseLocalId("base", ""),
    job: parseLocalId("car", ""),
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
    scope: { min: [-4, -1, -4], max: [4, 4, 4] } as const,
  };
  /** @param params - Complete or sparse public pins. @param seed - Deterministic world seed.
   * @returns A prepared witness, with sealed data checked by the registry. */
  async function prepare(params: ProviderData = {}, seed = 1729) {
    const result = await operation.prepare(
      { ...input, params, seed: parseWorldSeed(seed) },
      control,
    );
    if (result.kind !== "Witness") throw Error("Car preparation failed: " + JSON.stringify(result));
    return result.value;
  }
  /** @param prepared - Registry-approved preparation. @param level - Requested representation.
   * @returns SDK-verified buffers after checking the actual job budget and slot coverage. */
  async function build(prepared: PreparedAsset, level: number) {
    const result = await operation.build({ prepared, level, budget, token }, control);
    if (result.kind !== "Witness") throw Error("Car build failed: " + JSON.stringify(result));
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

/** @param built - One requested geometry level.
 * @returns Actual backing bytes, indexed bounds, triangle count and ground
 * patches by slot. The registration metadata and declared envelope are not
 * evidence of a tyre's contact with the road. Use only referenced vertices. */
function survey(built: BuiltAsset) {
  let triangles = 0,
    bottom = Infinity,
    top = -Infinity,
    back = Infinity,
    nose = -Infinity;
  const buffers = new Set<ArrayBufferLike>();
  const patches = new Map<string, { lo: number; hi: number; z: number }>();
  const slots = new Set<string>();
  for (const { positions: p, indices, normals, mapping, surfaces } of built.geometry) {
    triangles += indices.length / 3;
    buffers.add(p.buffer).add(indices.buffer).add(normals.buffer);
    if (mapping.kind === "uv0") buffers.add(mapping.uv.buffer);
    for (const { firstIndex, indexCount, slot } of surfaces) {
      slots.add(slot);
      for (let i = firstIndex; i < firstIndex + indexCount; i++) {
        const j = 3 * (indices[i] ?? NaN);
        const x = p[j] ?? NaN,
          y = p[j + 1] ?? NaN,
          z = p[j + 2] ?? NaN;
        bottom = Math.min(y, bottom);
        top = Math.max(y, top);
        nose = Math.max(z, nose);
        back = Math.min(z, back);
        // Tolerance exceeds Float32 quantization in the local metre frame,
        // yet is much less than the tyre grooves or the deck clearance.
        if (Math.abs(y) > 1e-6) continue;
        const span = patches.get(slot) ?? { lo: x, hi: x, z };
        span.lo = Math.min(span.lo, x);
        span.hi = Math.max(span.hi, x);
        patches.set(slot, span);
      }
    }
  }
  return {
    triangles,
    bottom,
    top,
    back,
    nose,
    patches,
    slots,
    bytes: [...buffers].reduce((n, b) => n + b.byteLength, 0),
  };
}

/** @param built - One worker representation, independent of recipe identity.
 * @returns Digest over actual transferred arrays, mappings and semantic intervals. */
function fingerprint(built: BuiltAsset) {
  const hash = createHash("sha256");
  for (const mesh of built.geometry) {
    hash.update(canonicalJson([mesh.id, mesh.surfaces, mesh.mapping.kind]));
    hash.update(mesh.positions).update(mesh.normals).update(mesh.indices);
    if (mesh.mapping.kind === "uv0") hash.update(mesh.mapping.uv);
    else hash.update(String(mesh.mapping.metresPerUnit));
  }
  return hash.digest("hex");
}

it("discovers a road car through the installed catalog and resolves its construction vocabulary", async () => {
  const { catalog, registry, pin, prepare } = await fixture();
  // A directory move must leave the exact catalog pin in pre-move saves resolvable.
  expect(vehicles.id).toBe("vehicles");
  const installed = await vehicles.assets();
  expect(await canonicalHash(installed.current.manifest)).toBe(
    "559b67004a04dbe07deb00782124b25ef6816e3bd85d4faf437491af24c786bc",
  );
  const expected = [{ availability: "Linked", symbol: { id: provider, outputs: [type] } }];
  expect(registry.discover(type, scope)).toMatchObject(expected);
  expect(registry.discover("automobile", scope)).toMatchObject(expected);
  const bundled = await linkWorkerAssetRegistry(catalog, control.signal);
  expect(bundled.discover(type, scope)).toMatchObject(expected);
  expect(catalog.resolve(design, "design", scope, "")).toMatchObject({ design: { type } });
  expect(() => registry.open("automobiles:Tyre", provider, scope)).toThrow(NoProvider);
  expect(
    () => new AssetRegistry(catalog, [linkAutomobile({ ...pin, digest: "a".repeat(64) })]),
  ).toThrow();
  const recipe = await prepare({
    design,
    body: "hatchback",
    powered: false,
    paint: 0,
    mirrors: "camera",
    roofGear: "lightbar",
    roof: "panorama",
  });
  expect(recipe).toMatchObject({
    provider,
    packageDigest: pin.digest,
    parameters: { body: "hatchback", paint: 0, powered: false, design },
  });
  const c = recipe.construction;
  for (const t of new Set(c.parts.map((p) => p.type)))
    expect(catalog.resolve(t, "type", scope, "").id).toBe(t);
  const values = new Set([
    ...c.slots.flatMap((slot) => [slot.substance, slot.appearance]),
    ...c.supports.map((s) => s.contract),
    ...c.attachments.map((a) => a.contract),
  ]);
  for (const id of values) expect(catalog.resolve(id, "value", scope, "").id).toBe(id);
  expect(c.body.kind).toBe("kinematic");
  expect(
    c.colliders.filter((s) => s.response === "solid" && s.shape.kind === "sphere"),
  ).toHaveLength(4);
  expect(c.colliders.filter((s) => s.response === "solid" && s.shape.kind === "box")).toHaveLength(
    2,
  );
});

it("matches parked tyre contacts and glass opacity to actual indexed geometry across three resolutions", async () => {
  const { prepare, build } = await fixture();
  const recipe = await prepare({
    body: "suv",
    height: 1.88,
    roof: "panorama",
    tint: 60,
    wheelbase: 62,
    length: 4.8,
    plate: false,
  });
  const c = recipe.construction;
  expect(c.lods.map((l) => l.level)).toEqual([0, 1, 2]);
  expect(c.supports).toHaveLength(4);
  expect(new Set(c.supports.map((s) => s.part)).size).toBe(4);
  expect(c.parts.some((p) => p.type === "automobiles:RegistrationPlate")).toBe(false);
  const slots = new Map(c.slots.map((s) => [String(s.id), s]));
  let priorTriangles = Infinity,
    priorBytes = Infinity;
  for (const lod of c.lods) {
    const built = await build(recipe, lod.level);
    const measured = survey(built);
    expect(measured.triangles).toBeLessThanOrEqual(Math.min(budget.triangles, lod.maxTriangles));
    expect(measured.bytes).toBeLessThanOrEqual(Math.min(budget.bytes, lod.maxBytes));
    expect(measured.triangles).toBeLessThan(priorTriangles);
    expect(measured.bytes).toBeLessThan(priorBytes);
    priorTriangles = measured.triangles;
    priorBytes = measured.bytes;
    expect(measured.bottom).toBeCloseTo(0, 6);
    expect(measured.top).toBeCloseTo(1.88, 6);
    const owners = new Set([...measured.slots].map((id) => slots.get(id)?.part));
    expect(owners).toEqual(new Set(lod.exactParts));
    expect(owners.has(undefined)).toBe(false);
    for (const panel of ["windshield", "backlight", "sunroof", "left.front", "right.front"]) {
      const part = "cabin." + panel;
      const slot = c.slots.find((s) => s.part === part);
      if (!slot) throw Error("Missing glass " + part);
      expect(measured.slots.has(slot.id)).toBe(true);
      expect(slot.optical).toEqual({ kind: "transmissive", transmittance: 0.4 });
    }
    // Project the transferred index ranges independently of the provider.
    // Enter from each side at the same YZ position. The opposite door has
    // the same paint but must lose the nearest-surface comparison. Above the
    // belt the same sight line instead meets the transmitting front pane.
    const surfaces = draws(recipe, built);
    for (const side of [-1, 1] as const) {
      const name = side === 1 ? "right" : "left";
      expect(axisHit(surfaces, 0.636, 0.192, 0, side)).toMatchObject({
        part: name + "FrontDoor",
        appearance: "automobiles:finish-body",
      });
      expect(axisHit(surfaces, 1.412, 0.192, 0, side)).toMatchObject({
        part: "cabin." + name + ".front",
        appearance: "automobiles:finish-glass",
      });
    }
    // The first upward-facing surface must be the transparent insert.
    // A hidden solid skin overlapping it would defeat a downward sight ray.
    expect(axisHit(surfaces, 0.085, -0.38, 1, 1)?.part).toBe("cabin.sunroof");
    const zRows = new Set<number>();
    for (const port of c.supports) {
      expect(port).toMatchObject({
        required: true,
        mode: "requiresSupport",
        contract: "automobiles:roadContact",
      });
      expect(lod.ports).toContain(port.id);
      const [x, y, z] = absolute(c, port.part, port.pose);
      expect(y).toBeCloseTo(0, 6);
      // A visually correct tread could still have an offset collider.
      const wheel = c.colliders.find((v) => v.part === port.part);
      if (wheel?.response !== "solid" || wheel.shape.kind !== "sphere")
        throw Error("Missing tyre proxy " + port.id);
      const [cx, cy, cz] = absolute(c, wheel.part, wheel.pose);
      expect(cx).toBeCloseTo(x, 6);
      expect(cz).toBeCloseTo(z, 6);
      expect(cy - wheel.shape.radius).toBeCloseTo(y, 6);
      // Probe a sidewall below the rim, where a filled-in arch would
      // hide the tyre. Use the link's station only to choose a ray.
      const tread = axisHit(surfaces, cy * 0.129, z + 0.003, 0, x < 0 ? -1 : 1);
      expect(tread?.part).toBe(port.part);
      zRows.add(z);
      const ground = [...measured.patches].some(([key, span]) => {
        const owner = slots.get(key)?.part;
        return (
          owner === port.part + ".tread" &&
          span.lo < x &&
          span.hi > x &&
          Math.abs(span.z - z) <= 1e-6
        );
      });
      expect(ground, port.id).toBe(true);
    }
    expect(zRows.size).toBe(2);
    expect(Math.max(...zRows) - Math.min(...zRows)).toBeCloseTo(4.8 * 0.62, 6);
  }
}, 15000);

it("replays the road car from detached recipe data and changes only the selected finish", async () => {
  const first = await fixture();
  const pins = { body: "coupe", doors: "two", roofGear: "rack", livery: "solid", paint: 0x59137d };
  const prepared = await first.prepare(pins);
  const original = fingerprint(await first.build(prepared, 0));
  const fresh = await fixture();
  const restored = validatePreparedAsset(
    decodeAssetRecipeRecord(JSON.parse(JSON.stringify(prepared))),
  );
  expect((await fresh.prepare(pins)).digest).toBe(prepared.digest);
  expect(fingerprint(await fresh.build(restored, 0))).toBe(original);
  const newSerial = await fresh.prepare(pins, 911);
  expect(fingerprint(await fresh.build(newSerial, 0))).not.toBe(original);
  const recoloured = await fresh.prepare({ ...pins, paint: 0xffffff });
  expect(recoloured.digest).not.toBe(prepared.digest);
  expect(fingerprint(await fresh.build(recoloured, 0))).toBe(original);
  const altered = { ...restored, parameters: { ...pins, paint: 1 } };
  await expect(fresh.build(altered, 0)).rejects.toMatchObject({ code: "InvalidAsset" });
  const item = gallery[0];
  if (!item) throw Error("Missing car editor");
  // The same indices under a new recipe must lead to a different visible
  // body swatch. A change to the recipe digest alone would be insufficient.
  for (const paint of [0x123456, 0xfedcba]) {
    const model = await item.build({ ...defaults, ...pins, paint, lod: "far", seed: 1729 });
    expect(model.meshes.find((m) => m.material === "automobiles:finish-body")?.color).toEqual(
      [16, 8, 0].map((shift) => ((paint >> shift) & 255) / 255),
    );
  }
}, 15000);

it("rejects invalid automobile pins and honors resource limits and cancellation", async () => {
  const { operation, input, prepare } = await fixture();
  for (const params of [
    null,
    [],
    { design: "automobiles:other" },
    { body: "truck" },
    { width: 1.582 },
    { wheelbase: 69 },
    { spokes: 3 },
    { tyreWidth: 158 },
    { doors: 3 },
    { paint: -1 },
    { powered: 1 },
    { axles: 3 },
  ]) {
    await expect(operation.prepare({ ...input, params }, control)).rejects.toMatchObject({
      code: "InvalidRequirement",
    });
  }
  const prepared = await prepare();
  const request = { prepared, level: 0, budget, token: input.token };
  for (const level of [-1, 0.5, 3]) {
    await expect(operation.build({ ...request, level }, control)).resolves.toMatchObject({
      kind: "Unknown",
      reason: "Unsupported",
    });
  }
  const denied = { kind: "Unknown", reason: "BudgetExceeded" };
  for (const key of ["work", "bytes", "triangles"]) {
    const allowance = { ...budget, [key]: 0 };
    await expect(
      operation.prepare({ ...input, budget: allowance }, control),
    ).resolves.toMatchObject(denied);
    await expect(
      operation.build({ ...request, budget: allowance }, control),
    ).resolves.toMatchObject(denied);
  }
  for (const lod of prepared.construction.lods) {
    for (const allowance of [
      { ...budget, bytes: lod.maxBytes - 1 },
      { ...budget, triangles: lod.maxTriangles - 1 },
    ]) {
      await expect(
        operation.build({ ...request, level: lod.level, budget: allowance }, control),
      ).resolves.toMatchObject(denied);
    }
  }
  const cancelled = { signal: AbortSignal.abort() };
  await expect(operation.prepare(input, cancelled)).rejects.toMatchObject({ name: "AbortError" });
  await expect(operation.build(request, cancelled)).rejects.toMatchObject({ name: "AbortError" });
}, 15000);

// Split each batch by parity to keep both halves under the headless
// runner's timeout, even when the detailed models occur next to one another.
for (const parity of [0, 1]) {
  const batch = parity === 0 ? "even" : "odd";
  it(
    "materializes the " + batch + " car presets with independent editor values",
    async () => {
      const item = gallery[0];
      if (!item) throw Error("Missing car editor");
      expect(item.id).toBe("modern-car");
      expect(item.presets.length).toBeGreaterThanOrEqual(28);
      const names = new Set<string>(),
        bodies = new Set<string>();
      for (const [i, entry] of item.presets.entries()) {
        names.add(entry.name);
        const { seed, lod, ...preview } = entry.values;
        const settings = serviceSettings(preview);
        expect(Object.keys(readCabinDetail(preview))).toEqual(Object.keys(defaultCabinDetail));
        if (entry.name.includes("Electric")) expect(settings.powerUnit).toBe("electric");
        const pins = Object.fromEntries(
          Object.entries(preview).filter(
            ([key]) =>
              !Object.hasOwn(serviceDefaults, key) && !Object.hasOwn(defaultCabinDetail, key),
          ),
        );
        expect(lod).toBe("near");
        expect(typeof seed).toBe("number");
        const p = parameters(pins);
        expect(p).toEqual(pins);
        bodies.add(p.body);
        if (i % 2 !== parity) continue;
        const model = await item.build(entry.values);
        const owners = model.meshes.flatMap((m) => m.surfaces?.map((r) => r.part) ?? [m.part]);
        expect(
          owners.some((name) => name.startsWith("cabin.interior.")),
          entry.name,
        ).toBe(true);
        const count = model.meshes.reduce((sum, m) => sum + m.indices.length / 3, 0);
        expect(count, entry.name).toBeGreaterThan(0);
        expect(count, entry.name).toBeLessThanOrEqual(budget.triangles);
        expect(
          model.meshes.some(
            (m) =>
              m.material === "automobiles:finish-glass" &&
              Math.abs((m.opacity ?? 1) - p.tint / 100) < 1e-8,
          ),
          entry.name,
        ).toBe(true);
      }
      expect(names.size).toBe(item.presets.length);
      const options = fields.find((f) => f.key === "body");
      if (options?.kind !== "select") throw Error("Missing body selector");
      expect(bodies).toEqual(new Set(options.options.map((o) => o.value)));
    },
    15000,
  );

  // Each of four independent seeds covers 25 complete, non-preset assignments.
  // Exercise the full control domains, including colour values and boolean pins.
  // Rotate levels to avoid allocating three entire models per matrix entry.
  for (const seed of [17, 79, 193, 421]) {
    it(
      "measures " + batch + " recombined road cars at seed " + String(seed),
      async () => {
        const { catalog, prepare, build } = await fixture();
        const types = new Set<string>();
        let state = seed;
        // Numerical Recipes LCG with unsigned 32-bit wrap. Use the high
        // fraction to sample all n values, including both range endpoints.
        const pick = (n: number) => {
          state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
          return Math.floor((state / 4294967296) * n);
        };
        for (let i = 0; i < 25; i++) {
          const values = Object.fromEntries(
            fields.map((field): readonly [string, number | string | boolean] => {
              if (field.kind === "toggle") return [field.key, pick(2) === 1];
              if (field.kind === "select") {
                const option = field.options[pick(field.options.length)];
                if (!option) throw Error("No choices for " + field.key);
                return [field.key, option.value];
              }
              if (field.kind !== "range") throw Error("Unexpected structured automobile setting");
              const n = Math.round((field.max - field.min) / field.step) + 1;
              return [field.key, Number((field.min + field.step * pick(n)).toFixed(6))];
            }),
          );
          // Advance the whole deterministic stream in both halves. Filtering
          // before the draws would silently repeat the first half of the sample.
          if (i % 2 !== parity) continue;
          const p = parameters(values);
          const recipe = await prepare(p, seed);
          for (const part of recipe.construction.parts) types.add(part.type);
          const level = i % 3;
          const model = await build(recipe, level);
          const m = survey(model);
          const row = "seed " + String(seed) + ", row " + String(i) + ", " + p.body;
          expect(m.bottom, row).toBeCloseTo(0, 6);
          expect(m.top, row).toBeGreaterThanOrEqual(p.height - 1e-6);
          expect(m.top, row).toBeLessThanOrEqual(p.height + 0.5);
          // End cap geometry should reach both bumpers to within 2% of length.
          // Extra bolt-on hardware is allowed beyond these nominal stations.
          expect(m.back, row).toBeLessThan(-0.48 * p.length);
          expect(m.nose, row).toBeGreaterThan(0.48 * p.length);
          expect(m.triangles, row).toBeLessThanOrEqual([50000, 22000, 9000][level] ?? 0);
        }
        for (const t of types) expect(catalog.resolve(t, "type", scope, "").id).toBe(t);
      },
      15000,
    );
  }
}
