import { expect, it } from "vitest";
import { AssetRegistry, NoProvider } from "@scenurgy/asset-runtime";
import {
  composePoses,
  decodeAssetRecipeRecord,
  rotateVector,
  sealAssetRecipe,
  validateBuiltAsset,
  validatePreparedAsset,
} from "@scenurgy/asset-sdk";
import type {
  AssetConstruction,
  AssetOperation,
  LocalPose,
  PreparedAsset,
  ProviderData,
} from "@scenurgy/asset-sdk";
import {
  canonicalHash,
  canonicalJson,
  loadCatalog,
  parseDurableId,
  parseLocalId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import { aircraftManifest, linkAircraft, parameters } from "@scenurgy/vehicles-pack/aircraft";
import { linkWorkerAssetRegistry } from "../../../apps/client/assets/committed/worker-asset-registry";
import { axisHit, draws, extents, geometryDigest, type Draw } from "./starship-probes";

const provider = "aircraft:civilAircraft",
  type = "aircraft:Aircraft",
  design = "aircraft:airframe-v1";
const scope = { setting: "test:coast" };
const budget = { work: 128, triangles: 250000, bytes: 16 * 1024 * 1024 };
const control = { signal: new AbortController().signal };

/** @returns A real provider installation under an unrelated setting. Only
 * the canonical manifest bytes and exact content pins are supplied to the
 * catalog. The bundled worker must find its own executable implementation. */
async function fixture() {
  const pin = {
    namespace: aircraftManifest.namespace,
    version: aircraftManifest.version,
    digest: await canonicalHash(aircraftManifest),
  };
  const setting = {
    schemaVersion: 1,
    namespace: "test",
    version: "1.0.0",
    dependencies: [pin],
    symbols: [{ id: scope.setting, kind: "setting", label: "Coastal survey" }],
  };
  const site = {
    namespace: setting.namespace,
    version: setting.version,
    digest: await canonicalHash(setting),
  };
  const sources = new Map([
    [pin.digest, canonicalJson(aircraftManifest)],
    [site.digest, canonicalJson(setting)],
  ]);
  const catalog = await loadCatalog([pin, site], {
    read: (requested) => {
      const value = sources.get(requested.digest);
      return Promise.resolve(value === undefined ? undefined : new TextEncoder().encode(value));
    },
  });
  const registry = new AssetRegistry(catalog, [linkAircraft(pin)]),
    operation = registry.open(type, provider, scope);
  const frame = parseDurableId("fixture:airfield", "");
  const token = {
    world: frame,
    timeline: frame,
    session: frame,
    revision: 0,
    writerEpoch: 1,
    branch: parseLocalId("base", ""),
    job: parseLocalId("airframe", ""),
  };
  const input = {
    frame,
    token,
    budget,
    catalog: catalog.lock,
    seed: parseWorldSeed(1729),
    feature: "coast/apron/vehicle",
    reads: [],
    dependencyFingerprint: await canonicalHash([]),
    params: {},
    scope: { min: [-160, -1, -160], max: [160, 100, 160] } as const,
  };
  /** @param params - Sparse design pins, with no gallery preference.
   * @param op - Direct or worker-resolved factory. @returns Sealed construction. */
  async function prepare(params: ProviderData = {}, op: AssetOperation = operation) {
    const result = await op.prepare({ ...input, params }, control);
    if (result.kind !== "Witness")
      throw Error("Aircraft preparation failed " + JSON.stringify(result));
    return result.value;
  }
  /** @param prepared - A new or restored construction. @param level - Selected detail.
   * @param op - Authorized registry operation. @returns Checked transfer buffers. */
  async function build(prepared: PreparedAsset, level: number, op: AssetOperation = operation) {
    const result = await op.build({ prepared, level, budget, token }, control);
    if (result.kind !== "Witness") throw Error("Aircraft build failed " + JSON.stringify(result));
    return result.value;
  }
  return { catalog, pin, registry, operation, input, prepare, build };
}

/** @param c - Sealed construction. @param key - Owning part. @param local - Frame in owner coordinates.
 * @returns Position in aircraft metres and local +Z expressed in the aircraft basis.
 * A port axis must be rotated through every ancestor, without a translation. */
function world(
  c: AssetConstruction,
  key: string,
  local: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] },
) {
  let id: string | undefined = key,
    pose = local;
  while (id) {
    const part = c.parts.find((p) => p.id === id);
    if (!part) throw Error("Missing aircraft part " + id);
    pose = composePoses(part.pose, pose);
    id = part.parent;
  }
  return { at: pose.position, axis: rotateVector([0, 0, 1], pose.rotation) };
}

/** @param c - Physical recipe. @param id - Owning part with one actuator or entry.
 * @returns First attachment in the common asset frame or a diagnostic. */
function port(c: AssetConstruction, id: string) {
  const joint = c.attachments.find((p) => p.part === id);
  if (!joint) throw Error("No attachment on " + id);
  return world(c, id, joint.pose);
}

it("links the pinned aircraft in an unrelated setting and replays detached recipes through the bundled worker", async () => {
  const f = await fixture(),
    worker = await linkWorkerAssetRegistry(f.catalog, control.signal);
  const offer = { symbol: { id: provider, outputs: [type] } };
  expect(new AssetRegistry(f.catalog, []).discover(type, scope)).toMatchObject([
    { ...offer, availability: "Unlinked" },
  ]);
  for (const registry of [f.registry, worker]) {
    expect(registry.discover(type, scope)).toMatchObject([{ ...offer, availability: "Linked" }]);
    expect(() => registry.open("aircraft:Wing", provider, scope)).toThrow(NoProvider);
  }
  expect(
    () => new AssetRegistry(f.catalog, [linkAircraft({ ...f.pin, digest: "a".repeat(64) })]),
  ).toThrow();
  expect(f.catalog.resolve(design, "design", scope, "")).toMatchObject({ design: { type } });
  const op = worker.open(type, provider, scope);
  // A short, tilted duct bank uses the same gateway as the wheeled airliner
  // below. No hidden assignment may introduce a conventional forward engine.
  const pins = {
    design,
    family: "tiltrotor",
    propulsion: "none",
    liftCount: 2,
    liftDuct: true,
    liftTilt: 37,
    length: 9,
    width: 1.7,
    height: 1.8,
    span: 12,
    liftDiameter: 3.2,
    wingtip: "plain",
    gear: "skids",
    windows: 4,
    doors: 1,
    rows: 3,
  };
  const prepared = await f.prepare(pins),
    c = prepared.construction;
  expect(prepared).toMatchObject({
    provider,
    outputType: type,
    packageDigest: f.pin.digest,
    parameters: pins,
  });
  const restored = validatePreparedAsset(
    decodeAssetRecipeRecord(JSON.parse(JSON.stringify(prepared))),
  );
  expect((await f.prepare(pins, op)).digest).toBe(prepared.digest);
  for (const symbol of new Set(c.parts.map((p) => p.type)))
    expect(f.catalog.resolve(symbol, "type", scope, "").id).toBe(symbol);
  const ports = [...c.attachments, ...c.supports];
  const values = new Set([
    ...c.slots.flatMap((s) => [s.appearance, s.substance]),
    ...ports.map((p) => p.contract),
  ]);
  for (const symbol of values)
    expect(f.catalog.resolve(symbol, "value", scope, "").id).toBe(symbol);
  expect(c.parts.some((p) => p.type === "aircraft:Engine")).toBe(false);
  expect(c.parts.filter((p) => p.type === "aircraft:LiftRotor")).toHaveLength(2);
  expect(c.body.kind).toBe("kinematic");
  expect(c.supports.filter((s) => s.mode === "requiresSupport")).toHaveLength(2);
  expect(c.supports.filter((s) => s.mode === "supports")).toMatchObject([
    { contract: "aircraft:cabinFloor" },
  ]);
  expect(c.lods.map((l) => l.level)).toEqual([0, 1, 2]);
  const tilt = (37 * Math.PI) / 180;
  for (const motor of ["pod0.motor", "pod1.motor"]) {
    const pivot = port(c, motor),
      rotor = port(c, motor + ".rotor");
    expect(pivot.axis[0]).toBeCloseTo(1, 8);
    expect(rotor.axis[1]).toBeCloseTo(Math.cos(tilt), 8);
    expect(rotor.axis[2]).toBeCloseTo(Math.sin(tilt), 8);
    // The actual vector from the tilt pivot to the spin bearing must
    // point along the requested tilted axis with positive axial length.
    const dy = rotor.at[1] - pivot.at[1],
      dz = rotor.at[2] - pivot.at[2];
    expect(rotor.at[0]).toBeCloseTo(pivot.at[0], 8);
    expect(dy).toBeGreaterThan(0);
    expect(dz / dy).toBeCloseTo(Math.tan(tilt), 8);
  }
  let triangles = Infinity,
    bytes = Infinity;
  for (const lod of c.lods) {
    const model = await f.build(prepared, lod.level),
      stats = validateBuiltAsset(prepared, model);
    expect(stats.triangles).toBeLessThan(triangles);
    expect(stats.bytes).toBeLessThan(bytes);
    expect(stats.triangles).toBeLessThanOrEqual(lod.maxTriangles);
    expect(stats.bytes).toBeLessThanOrEqual(lod.maxBytes);
    expect(stats.bounds?.min[1]).toBeCloseTo(0, 5);
    expect(new Set(draws(prepared, model).map((r) => r.part))).toEqual(new Set(lod.exactParts));
    for (const p of ports) if (p.required) expect(lod.ports).toContain(p.id);
    expect(geometryDigest(await f.build(restored, lod.level, op))).toBe(geometryDigest(model));
    triangles = stats.triangles;
    bytes = stats.bytes;
  }
}, 45000);

// At 32 m length the 15% nose and 23% tail leave a 19.84 m cabin.
// The central wing reserves 6.4 m plus a 1/48-chord border on either side.
// Six panes and the 1.8-pitch front exit share 8 - 6.4/48 metres. At the
// first pane centre Z = 11.2 - 2.3 * (8 - 6.4/48) / 7.8 ≈ 8.88 m.
// Probe well inside both panes without consulting the assembly's transforms.
const survey = {
  length: 32,
  width: 4,
  height: 4,
  span: 30,
  windows: 10,
  doors: 2,
  doorWidth: 50,
  doorOpen: 0,
  interior: "none",
  tint: 60,
  wingStation: 40,
  wingShape: "rectangular",
  wingIncidence: 0,
  wingTwist: 0,
  wingHeight: 0,
  wingPanels: 0,
  rootChord: 20,
  sweep: 0,
  dihedral: 0,
  wingtip: "plain",
  engineDiameter: 2,
  engineStation: 40,
  engineLength: 3,
  spinnerMark: false,
  pylonGap: 20,
  bogie: 2,
  twin: true,
  noseTwin: false,
};

/** @param c - Deployed undercarriage. @param surfaces - All rendered geometry.
 * Ground rays start below the model and must reach each independent tyre.
 * A support on a neighbour or the axle centre fails even with a correct
 * overall bounding box. A small longitudinal bias avoids an exact edge ray. */
function contact(c: AssetConstruction, surfaces: readonly Draw[]) {
  expect(c.supports).toHaveLength(9);
  const tyreIds = new Set(c.parts.filter((p) => p.type === "aircraft:Tyre").map((p) => p.id));
  for (const p of c.supports) {
    expect(tyreIds.delete(p.part)).toBe(true);
    expect(p.mode).toBe("requiresSupport");
    const {
      at: [x, y, z],
      axis,
    } = world(c, p.part, p.pose);
    expect(axis[1]).toBeCloseTo(1, 8);
    expect(y).toBeCloseTo(0, 6);
    const tyre = surfaces.filter((s) => s.part === p.part);
    expect(extents(tyre, 1)[0]).toBeCloseTo(y, 6);
    const [left, right] = extents(tyre, 0);
    expect((left + right) / 2).toBeCloseTo(x, 5);
    const hit = axisHit(surfaces, x, z + 0.0001, 1, -1);
    expect(hit).toMatchObject({ part: p.part, appearance: "aircraft:finish-rubber" });
    expect(hit?.height).toBeCloseTo(y, 3);
    const box = c.colliders.find((b) => b.part === p.part);
    if (box?.response !== "solid" || box.shape.kind !== "box") throw Error("Missing wheel proxy");
    const centre = world(c, p.part, box.pose).at;
    expect(centre[0]).toBeCloseTo(x, 6);
    expect(centre[1] - box.shape.size[1] / 2).toBeCloseTo(0, 6);
    expect(centre[2]).toBeCloseTo(z, 6);
  }
  expect(tyreIds.size).toBe(0);
}

it("picks individual panes, closed exits, fan spinners, inlet lips, wings and grounded tyres at all levels", async () => {
  const f = await fixture(),
    recipe = await f.prepare(survey),
    c = recipe.construction;
  for (const symbol of new Set(c.parts.map((p) => p.type)))
    expect(f.catalog.resolve(symbol, "type", scope, "").id).toBe(symbol);
  const cy = world(c, "body").at[1];
  for (const level of [0, 1, 2]) {
    const surfaces = draws(recipe, await f.build(recipe, level));
    contact(c, surfaces);
    for (const side of [-1, 1] as const) {
      const name = side === 1 ? "right" : "left",
        frame = "body.deck0." + name + "Exit0",
        engine = "engine" + name + "0";
      const entry = port(c, frame),
        hinge = port(c, frame + ".leaf");
      expect(entry.axis[0]).toBeCloseTo(side, 8);
      expect(entry.at[1]).toBeLessThan(cy);
      expect(hinge.axis[1]).toBeCloseTo(1, 8);
      expect(hinge.at[2]).toBeGreaterThan(10.29);
      expect(axisHit(surfaces, cy + 0.1, 10.29, 0, side)).toMatchObject({
        part: frame + ".leaf",
        appearance: "aircraft:finish-skin",
      });
      const pane = "body.deck0." + name + "Window0.pane";
      expect(axisHit(surfaces, cy + 0.38, 8.88, 0, side)).toMatchObject({
        part: pane,
        appearance: "aircraft:finish-glass",
      });
      expect(c.slots.find((s) => s.part === pane)?.optical).toEqual({
        kind: "transmissive",
        transmittance: 0.4,
      });
      expect(c.slots.find((s) => s.part === frame + ".leaf")?.optical).toEqual({ kind: "opaque" });
      // The wing spans 15 m each side. At 40% span the drawings call
      // for two separate 2 m inlets. Measure the vertical centre from
      // their cowl triangles and cast forward rays through the full mesh.
      const [lo, hi] = extents(
          surfaces.filter((s) => s.part === engine + ".cowl"),
          1,
        ),
        y = (lo + hi) / 2;
      const fan = port(c, engine + ".fan");
      expect(fan.at[0]).toBeCloseTo(side * 6, 5);
      expect(fan.at[1]).toBeCloseTo(y, 5);
      expect(fan.axis[2]).toBeCloseTo(1, 8);
      expect(axisHit(surfaces, side * 6.045, y + 0.01, 2, 1)?.part).toBe(engine + ".fan.spinner");
      expect(axisHit(surfaces, side * 6.9, y + 0.01, 2, 1)).toMatchObject({
        part: engine + ".lip",
        appearance: "aircraft:finish-chrome",
      });
      expect(axisHit(surfaces, side * 11, 1.42, 1, 1)?.part).toBe(name + "wing");
    }
  }
}, 30000);

it("opens only the requested side, removing its closed leaf from the sight line and stowing wheel supports", async () => {
  const f = await fixture(),
    recipe = await f.prepare({
      ...survey,
      doorSelection: "frontLeft",
      doorOpen: 100,
      extension: 0,
    });
  const c = recipe.construction,
    cy = world(c, "body").at[1];
  expect(c.supports).toHaveLength(0);
  expect(c.parts.some((p) => p.type === "aircraft:Tyre")).toBe(false);
  for (const level of [0, 1, 2]) {
    const surfaces = draws(recipe, await f.build(recipe, level));
    // From the open left side the same ray reaches the opposite closed
    // leaf. Any hidden fuselage fill or duplicated near leaf would occlude it.
    expect(axisHit(surfaces, cy + 0.1, 10.29, 0, -1)).toMatchObject({
      part: "body.deck0.rightExit0.leaf",
    });
  }
}, 30000);

it("rejects incompatible and forged pins and keeps cancellation distinct from insufficient resources", async () => {
  const { operation, input, prepare, build } = await fixture();
  for (const params of [
    { design: "aircraft:unknown" },
    { wingLayout: "none", tailType: "twinBoom" },
    { engineCount: 2.5 },
    { wingtip: "impossible" },
  ])
    await expect(operation.prepare({ ...input, params }, control)).rejects.toMatchObject({
      code: "InvalidRequirement",
    });
  const prepared = await prepare(survey);
  const request = { prepared, level: 0, budget, token: input.token };
  for (const level of [-1, 0.5, 3])
    await expect(operation.build({ ...request, level }, control)).resolves.toMatchObject({
      kind: "Unknown",
      reason: "Unsupported",
    });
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
  // A nonzero limit just below measured allocation must also be enforced.
  const measured = validateBuiltAsset(prepared, await build(prepared, 0));
  for (const key of ["bytes", "triangles"] as const)
    await expect(
      operation.build({ ...request, budget: { ...budget, [key]: measured[key] - 1 } }, control),
    ).resolves.toMatchObject(denied);
  const cancelled = { signal: AbortSignal.abort() };
  await expect(operation.prepare(input, cancelled)).rejects.toMatchObject({ name: "AbortError" });
  await expect(operation.build(request, cancelled)).rejects.toMatchObject({ name: "AbortError" });
  await expect(build({ ...prepared, digest: "b".repeat(64) }, 0)).rejects.toMatchObject({
    code: "InvalidAsset",
  });
  // The outer digest of an internally inconsistent construction can still
  // be valid. A second check must bind that construction to the design pins.
  const { digest, ...record } = prepared;
  const altered = await sealAssetRecipe({
    ...record,
    parameters: { ...parameters(survey), design, windows: 7 },
  });
  expect(altered.digest).not.toBe(digest);
  await expect(build(altered, 0)).rejects.toMatchObject({ code: "InvalidAsset" });
}, 30000);
