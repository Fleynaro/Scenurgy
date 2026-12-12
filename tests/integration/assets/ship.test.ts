import { expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import { Scene } from "@babylonjs/core/scene";
import HavokPhysics from "@babylonjs/havok";
import { createUprightSweep } from "../../../apps/client/physics/capsule-sweep";
import { activateSolidBody } from "../../../apps/client/physics/primitive-physics";
import { AssetRegistry, NoProvider } from "@scenurgy/asset-runtime";
import { sealAssetRecipe, validateBuiltAsset } from "@scenurgy/asset-sdk";
import type { AssetOperation, PreparedAsset, ProviderData } from "@scenurgy/asset-sdk";
import {
  canonicalHash,
  canonicalJson,
  loadCatalog,
  parseDurableId,
  parseLocalId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import { shipsManifest, linkShip, layout, parameters } from "@scenurgy/vehicles-pack/ships";
import { linkWorkerAssetRegistry } from "../../../apps/client/assets/committed/worker-asset-registry";
import { axisHit, draws, extents, geometryDigest } from "./starship-probes";

const provider = "ships:watercraft",
  type = "ships:Ship",
  design = "ships:loft-v1";
const scope = { setting: "test:coast" };
const budget = { work: 128, triangles: 250000, bytes: 16 * 1024 * 1024 };
const control = { signal: new AbortController().signal };

/** @returns A real provider installation under an unrelated setting. Only
 * the canonical manifest bytes and exact content pins are supplied to the
 * catalog. The bundled worker must find its own executable implementation. */
async function fixture() {
  const pin = {
    namespace: shipsManifest.namespace,
    version: shipsManifest.version,
    digest: await canonicalHash(shipsManifest),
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
    [pin.digest, canonicalJson(shipsManifest)],
    [site.digest, canonicalJson(setting)],
  ]);
  const catalog = await loadCatalog([pin, site], {
    read: (requested) => {
      const value = sources.get(requested.digest);
      return Promise.resolve(value === undefined ? undefined : new TextEncoder().encode(value));
    },
  });
  const registry = new AssetRegistry(catalog, [linkShip(pin)]),
    operation = registry.open(type, provider, scope);
  const frame = parseDurableId("fixture:dock", "");
  const token = {
    world: frame,
    timeline: frame,
    session: frame,
    revision: 0,
    writerEpoch: 1,
    branch: parseLocalId("base", ""),
    job: parseLocalId("hull", ""),
  };
  const input = {
    frame,
    token,
    budget,
    catalog: catalog.lock,
    seed: parseWorldSeed(1729),
    feature: "coast/berth/vehicle",
    reads: [],
    dependencyFingerprint: await canonicalHash([]),
    params: {},
    scope: { min: [-160, -1, -160], max: [160, 100, 160] } as const,
  };
  /** @param params - Sparse design pins, with no gallery preference.
   * @param op - Direct or worker-resolved factory. @returns Sealed construction. */
  async function prepare(params: ProviderData = {}, op: AssetOperation = operation) {
    const result = await op.prepare({ ...input, params }, control);
    if (result.kind !== "Witness") throw Error("Ship preparation failed " + JSON.stringify(result));
    return result.value;
  }
  /** @param prepared - A new or restored construction. @param level - Selected detail.
   * @param op - Authorized registry operation. @returns Checked transfer buffers. */
  async function build(prepared: PreparedAsset, level: number, op: AssetOperation = operation) {
    const result = await op.build({ prepared, level, budget, token }, control);
    if (result.kind !== "Witness") throw Error("Ship build failed " + JSON.stringify(result));
    return result.value;
  }
  return { catalog, pin, registry, operation, input, prepare, build };
}

it("links the pinned marine provider in a new setting and guards every replay fence", async () => {
  const f = await fixture(),
    worker = await linkWorkerAssetRegistry(f.catalog, control.signal),
    op = worker.open(type, provider, scope);
  expect(f.catalog.resolve(design, "design", scope, "")).toMatchObject({ design: { type } });
  expect(() => worker.open("ships:Transom", provider, scope)).toThrow(NoProvider);
  const recipe = await f.prepare(
    { design, hulls: "catamaran", entrance: "through", windows: 14 },
    op,
  );
  const first = await f.build(recipe, 0),
    copy = structuredClone(recipe);
  expect(geometryDigest(await f.build(copy, 0, op))).toBe(geometryDigest(first));
  expect(
    await op.build(
      { prepared: recipe, level: 0, token: f.input.token, budget: { ...budget, triangles: 1 } },
      control,
    ),
  ).toMatchObject({ kind: "Unknown", reason: "BudgetExceeded" });
  expect(
    await op.build(
      { prepared: recipe, level: 0, token: f.input.token, budget: { ...budget, bytes: 100 } },
      control,
    ),
  ).toMatchObject({ kind: "Unknown", reason: "BudgetExceeded" });
  expect(
    await op.build({ prepared: recipe, level: 3, token: f.input.token, budget }, control),
  ).toMatchObject({ kind: "Unknown", reason: "Unsupported" });
  const altered = await sealAssetRecipe({
    ...recipe,
    construction: { ...recipe.construction, colliders: [] },
  });
  await expect(f.build(altered, 0)).rejects.toThrow();
  const controller = new AbortController();
  controller.abort();
  await expect(
    op.build(
      { prepared: recipe, level: 0, token: f.input.token, budget },
      { signal: controller.signal },
    ),
  ).rejects.toThrow();
});

it("hits the actual window and lintel, not a synthetic door panel, at all three levels", async () => {
  const f = await fixture(),
    p = parameters({ doorBias: 41, interior: true }),
    d = layout(p),
    recipe = await f.prepare(p),
    c = recipe.construction;
  expect(c.attachments.filter((port) => port.contract === "ships:entry")).toHaveLength(1);
  let previous = Infinity;
  for (const level of [0, 1, 2]) {
    const model = await f.build(recipe, level),
      surfaces = draws(recipe, model);
    const report = validateBuiltAsset(recipe, model, {
      maxBytes: budget.bytes,
      maxTriangles: budget.triangles,
    });
    expect(report.triangles).toBeLessThan(previous);
    previous = report.triangles;
    const room = surfaces.filter((s) => s.part.startsWith("vessel.house.room."));
    expect(room.length > 0).toBe(level === 0);
    const deck = surfaces.filter((s) => s.part === "vessel.deck");
    expect(extents(deck, 2)).toEqual([-p.length / 2, p.length / 2]);
    // Look from just outside the aft entrance towards the far bulkhead.
    // At every sampled shoulder and shin location the first solid must be beyond the room.
    for (const dx of [-0.33, 0, 0.33])
      for (const h of [0.16, 1.15, 1.85]) {
        const hit = axisHit(surfaces, d.doorX + dx, p.freeboard + h, 2, -1, d.aft - 0.6);
        expect(hit?.height).toBeCloseTo(d.fore, 3);
      }
    expect(
      axisHit(surfaces, d.doorX, p.freeboard + p.doorHeight + 0.11, 2, -1, d.aft - 0.6)?.part,
    ).toMatch(/\.aft\.head$/u);
    const mid = axisHit(
      surfaces,
      p.freeboard + 0.48 * p.floorHeight,
      d.mid,
      0,
      1,
      d.span / 2 + 0.1,
    );
    expect(mid?.appearance).toBe("ships:finish-glass");
    const floor = axisHit(surfaces, d.doorX, d.mid, 1, 1, p.freeboard + 1);
    expect(floor?.part).toBe(level === 0 ? "vessel.house.room.floor" : "vessel.deck");
  }
  const closed = await f.prepare({ ...p, interior: false });
  expect(closed.construction.attachments.some((port) => port.contract === "ships:entry")).toBe(
    false,
  );
  expect(closed.construction.parts.some((part) => part.id.startsWith("vessel.house.room"))).toBe(
    false,
  );
  const hit = axisHit(
    draws(closed, await f.build(closed, 0)),
    d.doorX,
    p.freeboard + 0.3,
    2,
    -1,
    d.aft - 0.6,
  );
  expect(hit?.height).toBeCloseTo(d.aft, 3);
});

it("moves a real upright Havok capsule through the aperture and blocks a shoulder, tall capsule and sealed wall", async () => {
  const f = await fixture();
  const bytes = await readFile("node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm");
  const havok = await HavokPhysics({ wasmBinary: new Uint8Array(bytes).buffer });
  const engine = new NullEngine(),
    scene = new Scene(engine);
  try {
    scene.useRightHandedSystem = true;
    expect(scene.enablePhysics(Vector3.Zero(), new HavokPlugin(false, havok))).toBe(true);
    const physics = scene.getPhysicsEngine();
    if (!physics) throw Error("No native engine");
    const stamp = { frame: parseDurableId("fixture:marina", ""), epoch: 1, tick: 2 };
    for (const interior of [true, false]) {
      // The 30 m design chooses 50% length at exactly midships. Independently
      // derive its ±7.5 m bulkheads; do not read the implementation's solution.
      const recipe = await f.prepare({
        length: 30,
        beam: 7,
        freeboard: 2,
        houseLength: 50,
        housePosition: 50,
        entrance: "through",
        doorWidth: 1,
        doorHeight: 2,
        interior,
      });
      const root = new TransformNode("moored", scene);
      expect(() => activateSolidBody(root, recipe.construction, 96)).toThrow(/limit/u);
      const lease = activateSolidBody(root, recipe.construction, 512);
      try {
        if (!root.physicsBody) throw Error("No compound");
        const domain = {
          ...stamp,
          covered: { min: [-8, -8, -20], max: [8, 10, 20] } as const,
          owners: new Map([[root.physicsBody, parseDurableId("fixture:boat", "")]]),
        };
        for (const height of [1.8, 2.12]) {
          const sweep = createUprightSweep(scene, () => domain, {
            height,
            radius: 0.3,
            maxDistance: 20,
            endpointError: 1e-5,
          });
          try {
            for (const x of [0, 0.43])
              for (const sign of [-1, 1]) {
                const centre = 2.035 + height / 2;
                const result = sweep.check({
                  ...stamp,
                  from: [x, centre, sign * 8.33],
                  to: [x, centre, -sign * 8.33],
                });
                expect(result.kind, JSON.stringify({ height, x, sign, interior, result })).toBe(
                  interior && x === 0 && height < 2 ? "Clear" : "Blocked",
                );
              }
          } finally {
            sweep.dispose();
          }
        }
        // Clear air alone is insufficient: probe native floor heights on both
        // landings, through the two thresholds and across the entire room.
        if (interior)
          for (let i = -33; i <= 33; i++) {
            const down = physics.raycast(new Vector3(0, 2.65, i / 4), new Vector3(0, 1.5, i / 4));
            expect(down.hasHit, "Deck seam " + String(i / 4)).toBe(true);
            expect(down.hitPointWorld.y).toBeCloseTo(2, 3);
          }
      } finally {
        lease.dispose();
        root.dispose();
      }
    }
  } finally {
    scene.dispose();
    engine.dispose();
  }
});

it("skips all room geometry above near while preserving structural entry contacts", async () => {
  const f = await fixture();
  const a = await f.prepare({ entrance: "through", deckBoards: 5, ceilingRibs: 2 });
  const b = await f.prepare({ entrance: "through", deckBoards: 40, ceilingRibs: 14 });
  expect(a.construction.colliders).toEqual(b.construction.colliders);
  expect(a.construction.attachments).toEqual(b.construction.attachments);
  for (const level of [0, 1, 2]) {
    const left = geometryDigest(await f.build(a, level)),
      right = geometryDigest(await f.build(b, level));
    expect(left === right, "Differing empty-room resolution at " + String(level)).toBe(level !== 0);
  }
}, 30_000);

it("keeps the lowest roof and its projected rim clear at the maximum admitted opening", async () => {
  // A conventional roof sheet 5% of a 2.45 m storey is 122.5 mm deep.
  // It used to clip the top 22.5 mm of this 2.35 m entry even though
  // the correct physics header and the 70 mm structural roof allowed it.
  const f = await fixture(),
    pins = {
      length: 30,
      beam: 7,
      freeboard: 2,
      houseLength: 50,
      housePosition: 50,
      floorHeight: 2.45,
      doorHeight: 2.35,
      coaming: 0.03,
      entrance: "through",
      ceilingRibs: 0,
    },
    recipe = await f.prepare(pins);
  for (const level of [0, 1, 2]) {
    const surfaces = draws(recipe, await f.build(recipe, level));
    for (const s of [-1, 1] as const) {
      // Approach from 80 cm outside each bulkhead, 2 mm below the top
      // of the clear opening; the opposite exit must also be unobstructed.
      const open = axisHit(surfaces, 0.13, 4.348, 2, s, s * 8.3);
      expect(!open || open.height * s < -8.25, JSON.stringify(open)).toBe(true);
      const blocked = axisHit(surfaces, 0.13, 4.352, 2, s, s * 8.3);
      expect(blocked?.part).toMatch(/\.(?:aft|fore)\.(?:head|trim)$/u);
    }
    // Near uses the visible interior lining, not the obscuring reverse of
    // another sheet. The bare structural underside remains in medium.
    if (level < 2) {
      const hit = axisHit(surfaces, 0.17, 0.43, 1, -1, 3);
      expect(hit?.part).toBe(
        level === 0 ? "vessel.house.room.ceiling" : "vessel.house.level0.roof",
      );
      expect(hit?.height).toBeCloseTo(level === 0 ? 4.379 : 4.38, 4);
    }
  }
});
